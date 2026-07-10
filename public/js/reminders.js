import { reminders_api } from './api.js';

export function human_reminder_lead(minutes) {
  const value = Number(minutes || 0);
  if (value === 0) return 'At start time';
  if (value % 1440 === 0) return `${value / 1440} ${value === 1440 ? 'day' : 'days'} before`;
  if (value % 60 === 0) return `${value / 60} ${value === 60 ? 'hour' : 'hours'} before`;
  return `${value} ${value === 1 ? 'minute' : 'minutes'} before`;
}

export function reminder_send_time(anchor_at, lead_minutes, timezone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (!anchor_at) return null;
  const send = new Date(new Date(anchor_at).getTime() - Number(lead_minutes || 0) * 60000);
  return new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(send);
}

export function lead_minutes_from_custom(value, unit) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error('Use a non-negative whole number.');
  if (unit === 'hours') return number * 60;
  if (unit === 'days') return number * 1440;
  return number;
}

export function create_reminder_editor({ root, entity_type, entity_id, anchor_at = null, timezone = null }) {
  let reminders = [];
  async function load() {
    if (!root || !entity_id) return;
    root.innerHTML = '<p class="muted">Loading Telegram reminders…</p>';
    try {
      reminders = await reminders_api.list(entity_type, entity_id);
      render();
    } catch (error) {
      root.innerHTML = `<p class="form-error">${error.message}</p>`;
    }
  }
  function render() {
    if (!anchor_at) {
      root.innerHTML = '<p class="muted">Add an exact date and time to enable Telegram reminders.</p>';
      return;
    }
    const rows = reminders.length ? reminders.map((reminder) => `
      <li class="reminder-row" data-id="${reminder.id}">
        <label><input type="checkbox" data-action="toggle" ${reminder.enabled ? 'checked' : ''}> ${human_reminder_lead(reminder.lead_minutes)}</label>
        <span class="muted">Sends ${reminder_send_time(reminder.anchor_at || anchor_at, reminder.lead_minutes, timezone || undefined)} · ${reminder.delivery_state}</span>
        <button class="btn-subtle" type="button" data-action="delete">Remove</button>
      </li>`).join('') : '<li class="muted">No Telegram reminders are attached.</li>';
    root.innerHTML = `
      <section class="reminder-editor" aria-label="Telegram reminders">
        <h4>Telegram reminders</h4>
        <ul class="reminder-list">${rows}</ul>
        <div class="reminder-add">
          <input type="number" min="0" step="1" value="30" aria-label="Reminder amount">
          <select aria-label="Reminder unit"><option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option></select>
          <span>before</span>
          <button class="btn-subtle" type="button" data-action="add">Add reminder</button>
        </div>
      </section>`;
  }
  root?.addEventListener('click', async (event) => {
    const action = event.target?.dataset?.action;
    if (!action) return;
    const row = event.target.closest('[data-id]');
    try {
      if (action === 'add') {
        const input = root.querySelector('.reminder-add input');
        const unit = root.querySelector('.reminder-add select');
        await reminders_api.create({ entity_type, entity_id, lead_minutes: lead_minutes_from_custom(input.value, unit.value) });
      } else if (action === 'delete') {
        await reminders_api.delete(row.dataset.id);
      }
      await load();
    } catch (error) { root.insertAdjacentHTML('afterbegin', `<p class="form-error">${error.message}</p>`); }
  });
  root?.addEventListener('change', async (event) => {
    if (event.target?.dataset?.action !== 'toggle') return;
    const row = event.target.closest('[data-id]');
    try { await reminders_api.update(row.dataset.id, { enabled: event.target.checked }); await load(); }
    catch (error) { root.insertAdjacentHTML('afterbegin', `<p class="form-error">${error.message}</p>`); }
  });
  return { load, render, reminders: () => reminders };
}
