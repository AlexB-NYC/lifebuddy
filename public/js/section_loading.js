export const DEFAULT_SECTION_LOADING_TEXT = 'Loading...';

export function normalize_section_loading_text(text = DEFAULT_SECTION_LOADING_TEXT) {
  const normalized = String(text || '').trim();
  return normalized || DEFAULT_SECTION_LOADING_TEXT;
}

function resolve_section(section_or_id) {
  if (!section_or_id) return null;
  if (typeof section_or_id !== 'string') return section_or_id;
  if (typeof document === 'undefined') return null;
  return document.getElementById(section_or_id);
}

function create_section_loading_element(text) {
  const loader = document.createElement('div');
  loader.className = 'section-loading';
  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-live', 'polite');
  loader.setAttribute('aria-busy', 'true');

  const indicator = document.createElement('span');
  indicator.className = 'section-loading__indicator';
  indicator.setAttribute('aria-hidden', 'true');

  const dot_one = document.createElement('span');
  const dot_two = document.createElement('span');
  const dot_three = document.createElement('span');
  indicator.append(dot_one, dot_two, dot_three);

  const message = document.createElement('span');
  message.className = 'section-loading__text';
  message.textContent = normalize_section_loading_text(text);

  loader.append(indicator, message);
  return loader;
}

export function show_section_loading(section_or_id, { text = DEFAULT_SECTION_LOADING_TEXT } = {}) {
  const section = resolve_section(section_or_id);
  if (!section || typeof document === 'undefined') return null;

  let loader = section.querySelector('.section-loading');
  if (!loader) {
    loader = create_section_loading_element(text);
    const status = section.querySelector('.todo-states');
    if (status?.parentNode === section) status.insertAdjacentElement('afterend', loader);
    else section.prepend(loader);
  }

  const message = loader.querySelector('.section-loading__text');
  if (message) message.textContent = normalize_section_loading_text(text);
  loader.hidden = false;
  loader.setAttribute('aria-busy', 'true');
  section.setAttribute('aria-busy', 'true');
  section.classList.add('is-section-loading');
  return loader;
}

export function hide_section_loading(section_or_id) {
  const section = resolve_section(section_or_id);
  if (!section) return false;

  const loader = section.querySelector('.section-loading');
  if (loader) {
    loader.hidden = true;
    loader.setAttribute('aria-busy', 'false');
  }
  section.removeAttribute('aria-busy');
  section.classList.remove('is-section-loading');
  return !!loader;
}
