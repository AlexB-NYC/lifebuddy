import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { create_recurring_template, list_recurring_templates } from '../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const templates = await list_recurring_templates(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: templates, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const template = await create_recurring_template(context.env.DB, current_user_id(context), {
      ...body,
      source: body.source || 'web',
    });
    return json_response({ success: true, data: template, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
