import { looks_like_finance_message, parse_finance_message } from './finance_parser.mjs';
import { is_workouts_command, parse_workout_schedule_message } from './telegram_workout_scheduler.mjs';

export const UNKNOWN_COMMAND_TEXT = 'Unknown command. Type /help for more info.';

function clean_text(value) {
  return String(value || '')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function telegram_slash_command(text) {
  const trimmed = clean_text(text);
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^(\/\S+)(.*)$/);
  if (!match) return null;
  const token_without_mention = match[1].replace(/@[A-Za-z0-9_]+$/, '');
  return {
    normalized_text: `${token_without_mention}${match[2] || ''}`.trim(),
  };
}

export function classify_telegram_command(text) {
  const normalized = clean_text(text).toLowerCase();
  if (!normalized) return null;
  if (is_workouts_command(normalized)) return { kind: 'workouts' };
  if (/^\/(?:link|start)\s+[a-z0-9_-]{6,}$/i.test(normalized)) return { kind: 'link' };
  if (normalized === '/start') return { kind: 'start' };
  if (normalized === '/help' || normalized === 'help') return { kind: 'help' };
  if (normalized === 'list today' || normalized === '/today') return { kind: 'today' };
  if (normalized === 'list tomorrow' || normalized === '/tomorrow') return { kind: 'tomorrow' };
  if (/^\/?done(?:\s+\d+)?$/i.test(normalized)) return { kind: 'done' };
  if (/^\/?delete(?:\s+\d+)?$/i.test(normalized)) return { kind: 'delete' };
  if (/^\/?list(?:\s|$)/i.test(normalized)) return { kind: 'list' };
  if (/^\/?finances(?:\s|$)/i.test(normalized)) return { kind: 'finances' };
  return null;
}

function finance_route_for_text(text, options = {}) {
  if (!looks_like_finance_message(text)) return null;
  const parsed = parse_finance_message(text, options);
  if (!parsed) {
    return {
      route: 'finance_parse_failed',
      matched: true,
      reason: 'finance_message_parse_failed',
    };
  }
  return {
    route: 'finance',
    matched: true,
    reason: 'finance_parser_matched',
    parsed,
  };
}

export function classify_telegram_route(text, { channel = 'telegram', timezone = 'America/Los_Angeles', now = new Date() } = {}) {
  const normalized = clean_text(text);
  if (!normalized) {
    return { route: 'empty', matched: false, reason: 'empty_message' };
  }

  const slash_command = channel === 'telegram' ? telegram_slash_command(normalized) : null;
  if (slash_command) {
    const command = classify_telegram_command(slash_command.normalized_text);
    if (command) {
      return {
        route: 'command',
        matched: true,
        reason: 'known_slash_command',
        command,
        normalized_text: slash_command.normalized_text,
      };
    }
    return {
      route: 'unknown_command',
      matched: true,
      reason: 'unknown_slash_command',
      normalized_text: slash_command.normalized_text,
      response_text: UNKNOWN_COMMAND_TEXT,
    };
  }

  const command = classify_telegram_command(normalized);
  if (command) {
    return {
      route: 'command',
      matched: true,
      reason: 'known_command',
      command,
      normalized_text: normalized,
    };
  }

  const workout = channel === 'telegram'
    ? parse_workout_schedule_message(normalized, { allow_bare_number: false })
    : null;
  if (workout?.matched) {
    return {
      route: 'workout',
      matched: true,
      reason: 'direct_workout_schedule_matched',
      parsed: workout,
    };
  }

  const finance = finance_route_for_text(normalized, { timezone, now });
  if (finance) return finance;

  return {
    route: 'journal',
    matched: true,
    reason: 'default_journal',
  };
}
