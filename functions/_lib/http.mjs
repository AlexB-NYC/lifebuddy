export function json_response(data, init = {}) {
  return new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json; charset=utf-8', ...(init.headers || {}) },
    ...init,
  });
}

export function error_response(message, status = 400) {
  return json_response({ success: false, data: null, error: message }, { status });
}

export async function read_json(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
