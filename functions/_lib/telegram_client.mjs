export async function send_telegram_message(env = {}, chat_id, text, fetch_impl = fetch) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.log('TELEGRAM_BOT_TOKEN is not configured; would send Telegram reply.');
    return { skipped: true };
  }

  const response = await fetch_impl(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    console.error(`Telegram sendMessage failed with status ${response.status}.`);
    return { ok: false };
  }

  return { ok: true };
}
