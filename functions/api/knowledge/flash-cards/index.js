import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import {
  list_available_knowledge_flash_cards,
  normalize_knowledge_subject,
} from '../../../_lib/knowledge_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Knowledge storage is not configured.', 503);
  try {
    const subject = normalize_knowledge_subject(new URL(context.request.url).searchParams.get('subject'));
    const cards = await list_available_knowledge_flash_cards(
      context.env.DB,
      current_user_id(context),
      subject,
      new Date(),
    );
    return json_response({ success: true, data: { subject, cards }, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
