import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import {
  get_knowledge_flash_card_category_counts,
  list_available_knowledge_flash_cards,
  list_knowledge_flash_cards_by_category,
  normalize_knowledge_flash_card_category,
  normalize_knowledge_subject,
} from '../../../_lib/knowledge_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Knowledge storage is not configured.', 503);
  try {
    const search_params = new URL(context.request.url).searchParams;
    const subject = normalize_knowledge_subject(search_params.get('subject'));
    const category = normalize_knowledge_flash_card_category(search_params.get('category'));
    const user_id = current_user_id(context);
    const now = new Date();
    const cards = category
      ? await list_knowledge_flash_cards_by_category(context.env.DB, user_id, subject, category)
      : await list_available_knowledge_flash_cards(context.env.DB, user_id, subject, now);
    const category_counts = await get_knowledge_flash_card_category_counts(
      context.env.DB,
      user_id,
      subject,
    );
    return json_response({
      success: true,
      data: { subject, category, cards, category_counts },
      error: null,
    });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
