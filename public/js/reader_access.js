const status = document.getElementById('status');

async function submit_json(form, payload) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  status.textContent = '';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      status.textContent = result.error || 'The request could not be completed.';
      return null;
    }
    return result;
  } catch {
    status.textContent = 'LifeBuddy could not complete the request. Reload to check the current status.';
    return null;
  } finally {
    button.disabled = false;
  }
}

const sign_in = document.getElementById('reader-sign-in');
if (sign_in) {
  sign_in.addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = sign_in.elements.code;
    const code = field.value.trim();
    field.value = '';
    if (await submit_json(sign_in, { code })) location.replace('/reader');
    else field.focus();
  });
}

const sign_out = document.getElementById('reader-sign-out');
if (sign_out) {
  sign_out.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (await submit_json(sign_out, {})) location.replace('/reader');
  });
}

const issue = document.getElementById('issue-grant');
if (issue) {
  const display = document.getElementById('issued-code');
  const value = document.getElementById('code-value');
  const dismiss = document.getElementById('dismiss-code');
  issue.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await submit_json(issue, {
      label: issue.elements.label.value.trim(),
      days: Number(issue.elements.days.value),
    });
    if (!result) return;
    value.textContent = result.data.code;
    document.getElementById('code-expires').textContent = result.data.code_expires_at;
    display.hidden = false;
    issue.hidden = true;
    dismiss.focus();
  });
  dismiss.addEventListener('click', () => {
    value.textContent = '';
    location.reload();
  });
  window.addEventListener('pagehide', () => { value.textContent = ''; });
  window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
}

for (const form of document.querySelectorAll('form[data-revoke]')) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (await submit_json(form, {})) location.reload();
  });
}
