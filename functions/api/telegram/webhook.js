import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { create_platform_logger, create_request_id } from '../../_lib/platform_logger.mjs';
import { send_telegram_message } from '../../_lib/telegram_client.mjs';
import { handle_incoming_message } from '../../_lib/journal_service.mjs';

function display_name(from = {}) {
  return [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || undefined;
}

function normalized_message_from_update(update) {
  const message = update?.message;
  if (!message || typeof message.text !== 'string' || !message.from || !message.chat) return null;

  return {
    channel: 'telegram',
    external_user_id: String(message.from.id),
    display_name: display_name(message.from),
    text: message.text,
    received_at: message.date ? new Date(message.date * 1000).toISOString() : new Date().toISOString(),
    external_message_id: `telegram:${message.chat.id}:${message.message_id}`,
    raw_payload: {
      update_id: update.update_id,
      chat_id: message.chat.id,
      message_id: message.message_id,
    },
  };
}

export async function onRequestPost(context) {
  const request_id = create_request_id();
  const log = create_platform_logger(context.env, { request_id, source: 'telegram' });
  const expected_secret = context.env.TELEGRAM_WEBHOOK_SECRET;
  const actual_secret = context.request.headers.get('X-Telegram-Bot-Api-Secret-Token');

  if (!expected_secret || actual_secret !== expected_secret) {
    await log({
      level: 'warn',
      operation: 'telegram.webhook.rejected',
      message: 'Rejected Telegram webhook with invalid secret.',
    });
    return error_response('Invalid Telegram webhook secret.', 401);
  }

  const update = await read_json(context.request);
  if (!update) {
    await log({
      level: 'warn',
      operation: 'telegram.webhook.invalid_json',
      message: 'Rejected invalid Telegram update payload.',
    });
    return error_response('Invalid Telegram update.', 400);
  }

  const incoming = normalized_message_from_update(update);
  await log({
    operation: 'telegram.webhook.received',
    message: incoming ? 'Received Telegram webhook message.' : 'Ignored unsupported Telegram update.',
    details: {
      update_id: update.update_id,
      message_id: update.message?.message_id,
      chat_id: update.message?.chat?.id,
      external_user_id: update.message?.from?.id,
      message_text: update.message?.text,
      ignored: !incoming,
    },
  });
  if (!incoming) return json_response({ success: true, data: { ignored: true }, error: null });

  try {
    const outgoing = await handle_incoming_message({
      db: context.env.DB,
      env: context.env,
      message: incoming,
      request_id,
      logger: log,
    });

    await send_telegram_message(context.env, update.message.chat.id, outgoing.text).then(() => log({
      operation: 'telegram.send_message.success',
      message: 'Sent Telegram response.',
      details: {
        chat_id: update.message.chat.id,
        response_text: outgoing.text,
      },
    })).catch((error) => {
      console.error('Telegram reply failed.');
      return log({
        level: 'error',
        operation: 'telegram.send_message.error',
        message: 'Telegram response send failed.',
        details: {
          chat_id: update.message.chat.id,
          error: error?.message || String(error),
        },
      });
    });

    return json_response({ success: true, data: { ok: true }, error: null });
  } catch (error) {
    console.error('Telegram webhook processing failed.');
    await log({
      level: 'error',
      operation: 'telegram.webhook.processing_error',
      message: 'Telegram webhook processing failed.',
      details: { error: error?.message || String(error) },
    });
    return json_response({ success: true, data: { ok: false }, error: null });
  }
}
