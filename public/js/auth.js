import { auth_api } from './api.js';

let auth_initialized = false;

function clear_lifebuddy_storage() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('lifebuddy.'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore unavailable storage.
  }
}

function elements() {
  return {
    login_form: document.getElementById('login-form'),
    signup_form: document.getElementById('signup-form'),
    status: document.getElementById('auth-status'),
    telegram_panel: document.getElementById('telegram-setup-panel'),
    telegram_bot_label: document.getElementById('telegram-bot-label'),
    telegram_command: document.getElementById('telegram-link-command'),
    telegram_instructions: document.getElementById('telegram-setup-instructions'),
    continue_button: document.getElementById('continue-to-app'),
  };
}

function set_status(message, is_error = false) {
  const { status } = elements();
  if (!status) return;

  status.textContent = message || '';
  status.classList.toggle('settings-status--error', !!is_error);
}

function form_payload(form) {
  const data = new FormData(form);
  const payload = {
    email: String(data.get('email') || '').trim(),
    password: String(data.get('password') || ''),
  };

  if (data.has('password_confirm')) {
    payload.password_confirm = String(data.get('password_confirm') || '');
  }

  return payload;
}

function signup_payload(form) {
  const payload = form_payload(form);

  if (payload.password !== payload.password_confirm) {
    throw new Error('Passwords do not match.');
  }

  return payload;
}

function set_mode(mode) {
  const { login_form, signup_form, telegram_panel } = elements();
  const signup = mode === 'signup';

  login_form.hidden = signup;
  signup_form.hidden = !signup;
  telegram_panel.hidden = true;
  set_status('');
}

function render_telegram_setup(setup) {
  const {
    login_form,
    signup_form,
    telegram_panel,
    telegram_bot_label,
    telegram_command,
    telegram_instructions,
  } = elements();

  login_form.hidden = true;
  signup_form.hidden = true;
  telegram_panel.hidden = false;

  telegram_bot_label.textContent = setup.bot_username
    ? `@${setup.bot_username.replace(/^@/, '')}`
    : 'your configured LifeBuddy Telegram bot';

  telegram_command.textContent = `/link ${setup.code}`;
  telegram_instructions.innerHTML = '';

  (setup.instructions || []).forEach((instruction) => {
    const item = document.createElement('li');
    item.textContent = instruction;
    telegram_instructions.appendChild(item);
  });
}

function go_to_app() {
  window.location.href = '/';
}

export default function initialize_auth() {
  if (auth_initialized) return;

  const { login_form, signup_form, continue_button } = elements();
  if (!login_form && !signup_form) return;

  auth_initialized = true;

  login_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_status('Signing in...');

    try {
      await auth_api.login(form_payload(event.currentTarget));
      clear_lifebuddy_storage();
      go_to_app();
    } catch (error) {
      set_status(error.message, true);
    }
  });

  signup_form?.addEventListener('submit', async (event) => {
    event.preventDefault();

    let payload;

    try {
      payload = signup_payload(event.currentTarget);
    } catch (error) {
      set_status(error.message, true);
      return;
    }

    set_status('Creating account...');

    try {
      const data = await auth_api.signup(payload);
      clear_lifebuddy_storage();
      render_telegram_setup(data.telegram_setup);
      set_status('Account created.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  document.querySelectorAll('[data-auth-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      set_mode(button.dataset.authMode);
    });
  });

  continue_button?.addEventListener('click', go_to_app);
}