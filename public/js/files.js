import { my_files_api } from './api.js';

function pad2(value) {
  return String(value).padStart(2, '0');
}

function timestamp_filename_part(date = new Date()) {
  return [
    date.getFullYear(),
    pad2(date.getMonth() + 1),
    pad2(date.getDate()),
    pad2(date.getHours()),
    pad2(date.getMinutes()),
    pad2(date.getSeconds()),
  ].join('-');
}

function set_status(message, type = '') {
  const status = document.getElementById('my-files-status');
  if (!status) return;
  status.textContent = message || '';
  status.className = `todo-states${type ? ` my-files-status--${type}` : ''}`;
}

function set_text_status(message, type = '') {
  const status = document.getElementById('my-files-text-status');
  if (!status) return;
  status.textContent = message || '';
  status.className = `form-message${type ? ` my-files-status--${type}` : ''}`;
}

export function normalize_text_filename(name, now = new Date()) {
  const fallback = `note-${timestamp_filename_part(now)}.txt`;
  let cleaned = String(name || '')
    .trim()
    .replace(/[/\\]/g, '-')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) cleaned = fallback;
  if (!cleaned.toLowerCase().endsWith('.txt')) cleaned += '.txt';
  return cleaned;
}

export function human_file_size(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return 'Unknown size';
  if (value === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / (1024 ** index);
  return `${amount.toFixed(amount >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function format_timestamp(value) {
  if (!value) return 'Unknown time';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function create_files_store() {
  return {
    files: [],
    usage: null,
    initialized: false,
    is_loading: false,
    last_refreshed_at: null,
  };
}

export async function load_my_files_data(store) {
  store.is_loading = true;
  set_status('Refreshing files...');
  const data = await my_files_api.list();
  store.files = data.files || [];
  store.usage = data.usage || null;
  store.last_refreshed_at = new Date().toISOString();
  store.initialized = true;
  store.is_loading = false;
  set_status('File list is up to date.', 'success');
}

function render_usage(store) {
  const usage = document.getElementById('my-files-usage');
  if (!usage) return;
  const data = store.usage;
  if (!data) {
    usage.textContent = '';
    return;
  }
  usage.textContent = `${human_file_size(data.used_bytes)} of ${human_file_size(data.max_bytes)} used · ${data.file_count}/${data.max_file_count} files · max ${human_file_size(data.max_file_bytes)} per file`;
}

function render_last_refreshed(store) {
  const node = document.getElementById('my-files-last-refreshed');
  if (!node) return;
  node.textContent = store.last_refreshed_at ? `Last refreshed ${format_timestamp(store.last_refreshed_at)}` : '';
}

function render_file_item(file, on_delete) {
  const item = document.createElement('article');
  item.className = 'my-file-item';

  const details = document.createElement('div');
  details.className = 'my-file-item__details';
  const name = document.createElement('strong');
  name.className = 'my-file-item__name';
  name.textContent = file.name || file.original_filename || 'Untitled file';
  const meta = document.createElement('span');
  meta.className = 'my-file-item__meta';
  meta.textContent = `${human_file_size(file.size_bytes)} · ${file.content_type || 'application/octet-stream'} · ${format_timestamp(file.created_at || file.uploaded_at)}`;
  details.append(name, meta);

  const actions = document.createElement('div');
  actions.className = 'my-file-item__actions';
  const open = document.createElement('a');
  open.className = 'btn-subtle';
  open.href = my_files_api.open_url(file.id);
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.textContent = 'Open';
  const download = document.createElement('a');
  download.className = 'btn-subtle';
  download.href = my_files_api.download_url(file.id);
  download.textContent = 'Download';
  const delete_button = document.createElement('button');
  delete_button.className = 'btn-subtle btn-danger';
  delete_button.type = 'button';
  delete_button.textContent = 'Delete';
  delete_button.addEventListener('click', () => on_delete(file));
  actions.append(open, download, delete_button);

  item.append(details, actions);
  return item;
}

export function render_my_files(store, on_delete = (file) => delete_file(store, file)) {
  const list = document.getElementById('my-files-list');
  if (!list) return;
  render_usage(store);
  render_last_refreshed(store);
  list.textContent = '';
  if (!store.files.length) {
    const empty = document.createElement('p');
    empty.className = 'finance-empty';
    empty.textContent = store.initialized ? 'No files yet.' : 'Open My Files to load your stored files.';
    list.appendChild(empty);
    return;
  }
  store.files.forEach((file) => {
    list.appendChild(render_file_item(file, on_delete));
  });
}

function selected_file_label(file) {
  return file ? `${file.name} (${human_file_size(file.size)})` : 'No file selected';
}

async function refresh_and_render(store) {
  try {
    await load_my_files_data(store);
    render_my_files(store, (file) => delete_file(store, file));
  } catch (error) {
    store.is_loading = false;
    set_status(error.message, 'error');
    render_my_files(store, (file) => delete_file(store, file));
  }
}

async function upload_file(store, event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = document.getElementById('my-files-upload-input');
  const [file] = input?.files || [];
  if (!file) {
    set_status('Choose a file before uploading.', 'error');
    return;
  }
  const form_data = new FormData();
  form_data.append('file', file);
  form_data.append('source', 'upload');
  const button = document.getElementById('my-files-upload-submit');
  if (button) button.disabled = true;
  set_status(`Uploading ${file.name}...`);
  try {
    await my_files_api.upload(form_data);
    form.reset();
    const selected = document.getElementById('my-files-selected-file');
    if (selected) selected.textContent = selected_file_label(null);
    await refresh_and_render(store);
  } catch (error) {
    set_status(error.message, 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

async function save_text_file(store) {
  const filename_input = document.getElementById('my-files-text-filename');
  const text_area = document.getElementById('my-files-text-content');
  const text = text_area?.value || '';
  if (!text.trim()) {
    set_text_status('Paste some text before saving.', 'error');
    return;
  }
  const filename = normalize_text_filename(filename_input?.value);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const file = typeof File === 'function'
    ? new File([blob], filename, { type: 'text/plain;charset=utf-8' })
    : blob;
  const form_data = new FormData();
  form_data.append('file', file, filename);
  form_data.append('source', 'text');
  const button = document.getElementById('my-files-save-text');
  if (button) button.disabled = true;
  set_text_status('Saving text file...');
  try {
    await my_files_api.upload(form_data);
    if (filename_input) filename_input.value = '';
    if (text_area) text_area.value = '';
    set_text_status(`Saved ${filename}.`, 'success');
    await refresh_and_render(store);
  } catch (error) {
    set_text_status(error.message, 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

function clear_text_form() {
  const filename_input = document.getElementById('my-files-text-filename');
  const text_area = document.getElementById('my-files-text-content');
  if (filename_input) filename_input.value = '';
  if (text_area) text_area.value = '';
  set_text_status('');
}

async function delete_file(store, file) {
  const label = file.name || file.original_filename || 'this file';
  if (!window.confirm(`Delete "${label}"?`)) return;
  set_status(`Deleting ${label}...`);
  try {
    await my_files_api.delete(file.id);
    await refresh_and_render(store);
  } catch (error) {
    set_status(error.message, 'error');
  }
}

export function wire_files_controls(store) {
  document.getElementById('my-files-upload-form')?.addEventListener('submit', (event) => upload_file(store, event));
  document.getElementById('my-files-refresh')?.addEventListener('click', () => refresh_and_render(store));
  document.getElementById('my-files-save-text')?.addEventListener('click', () => save_text_file(store));
  document.getElementById('my-files-clear-text')?.addEventListener('click', clear_text_form);
  document.getElementById('my-files-upload-input')?.addEventListener('change', (event) => {
    const [file] = event.currentTarget.files || [];
    const selected = document.getElementById('my-files-selected-file');
    if (selected) selected.textContent = selected_file_label(file);
  });
}

export function refresh_my_files(store) {
  return refresh_and_render(store);
}
