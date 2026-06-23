import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { get_app_timezone } from '../../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { get_journal_entry, has_db } from '../../../_lib/journal_repository.mjs';
import {
  calculate_snoozed_until,
  clear_journal_entry_snooze,
  normalize_snooze_settings,
  upsert_journal_entry_snooze,
} from '../../../_lib/journal_snooze_repository.mjs';
import { load_user_settings } from '../../../_lib/settings_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);
  const user_id = current_user_id(context);
  const entry_id = context.params.id;
  const entry = await get_journal_entry(context.env.DB, entry_id, user_id);
  if (!entry) return error_response('Journal entry not found.', 404);

  const body = await read_json(context.request).catch(() => null) || {};
  const settings = await load_user_settings(context.env.DB, user_id);
  const input = body.use_default === true
    ? settings.journal?.default_snooze
    : {
      mode: body.mode,
      unit: body.unit,
      amount: body.amount,
    };

  let normalized;
  let snoozed_until;
  try {
    normalized = normalize_snooze_settings(input, settings.journal?.default_snooze);
    snoozed_until = calculate_snoozed_until({
      entry,
      ...normalized,
      now: new Date(),
      timezone: entry.timezone || get_app_timezone(context.env),
    });
  } catch (error) {
    return error_response(error.message, 400);
  }

  await upsert_journal_entry_snooze(context.env.DB, {
    user_id,
    entry_id,
    snoozed_until,
    now: new Date(),
  });
  const updated = await get_journal_entry(context.env.DB, entry_id, user_id);
  return json_response({
    success: true,
    data: {
      entry: updated,
      snooze: updated.snooze,
      settings: normalized,
    },
    error: null,
  });
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);
  const user_id = current_user_id(context);
  const entry = await get_journal_entry(context.env.DB, context.params.id, user_id);
  if (!entry) return error_response('Journal entry not found.', 404);
  await clear_journal_entry_snooze(context.env.DB, user_id, context.params.id);
  const updated = await get_journal_entry(context.env.DB, context.params.id, user_id);
  return json_response({ success: true, data: { entry: updated, snooze: null }, error: null });
}
