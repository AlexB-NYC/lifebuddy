import { current_user_id } from '../../../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../../../_lib/http.mjs';
import { has_db } from '../../../../_lib/journal_repository.mjs';
import { snooze_knowledge_flash_card } from '../../../../_lib/knowledge_repository.mjs';
import { snooze_spanish_conjugation_card } from '../../../../_lib/spanish_conjugation_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Knowledge storage is not configured.', 503);
  const body = await read_json(context.request).catch(() => null);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const card_id = decodeURIComponent(context.params.id);
    const snooze_card = card_id.startsWith('conjugation:')
      ? snooze_spanish_conjugation_card
      : snooze_knowledge_flash_card;
    const result = await snooze_card(
      context.env.DB,
      current_user_id(context),
      card_id,
      body.option || 'next',
      new Date(),
      body.direction,
    );
    return json_response({ success: true, data: result, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
