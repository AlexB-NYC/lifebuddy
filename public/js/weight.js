import { weight_api } from './api.js';
import { local_date_time } from './date_utils.js';

const KG_PER_UNIT = { lbs: 0.45359237, kg: 1 };
const DAY_MS = 86_400_000;
const date_label = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'medium' });

// ISO dates parse at UTC midnight, so clock changes never compress or stretch a day.
export function weight_series(entries, unit) {
  return entries.map(({ id, entry_date, weight_kg }) => {
    const date = Date.parse(entry_date);
    const value = weight_kg / KG_PER_UNIT[unit];
    return {
      id, entry_date, day: date / DAY_MS, value,
      date_label: date_label.format(date),
      weight_label: `${Number(value.toFixed(2))} ${unit}`,
    };
  });
}

function draw_chart(chart, points) {
  const width = chart.clientWidth;
  if (!width || !points.length) return;

  const start = points[0].day;
  const days = points.at(-1).day - start;
  const left = 50;
  const right = width - (days >= 365 ? 44 : 28);
  const bottom = chart.clientHeight - 32;
  const x = (day) => days ? left + (day - start) / days * (right - left) : (left + right) / 2;

  const weights = points.map((point) => point.value);
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  // Five grid lines, with room for a single reading or a flat series.
  const center = Number(((min + max) / 2).toFixed(1));
  const radius = Math.max(max - center, center - min);
  const step = Math.max(1, Math.ceil(radius * 10 / 2)) / 10;
  const y = (value) => 14 + (2 + (center - value) / step) * (bottom - 14) / 4;

  const grid = [];
  for (let i = -2; i <= 2; i++) {
    const value = center + i * step;
    grid.push(`<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/>
      <text x="${left - 10}" y="${y(value) + 4}" text-anchor="end">${value.toFixed(1)}</text>`);
  }

  const date_format = new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC', month: 'short', day: 'numeric', year: days >= 365 ? '2-digit' : undefined,
  });
  const label_width = days >= 365 ? 94 : 72;
  const intervals = Math.max(1, Math.floor((right - left) / label_width));
  const day_step = Math.max(1, Math.ceil(days / intervals));
  const ticks = [start];
  for (let offset = day_step; offset < days; offset += day_step) {
    if (x(start + days) - x(start + offset) >= label_width) ticks.push(start + offset);
  }
  if (days) ticks.push(start + days);
  for (const day of ticks) {
    const label = date_format.format(day * DAY_MS);
    grid.push(`<text x="${x(day)}" y="${bottom + 24}" text-anchor="middle">${label}</text>`);
  }

  const line = points.map(({ day, value }) => `${x(day)},${y(value)}`).join(' ');
  const dot_size = points.length * 9 > right - left ? 2.5 : 4.5;
  const dots = points.map((point) => `
    <circle cx="${x(point.day)}" cy="${y(point.value)}" r="${dot_size}">
      <title>${point.date_label} · ${point.weight_label}</title>
    </circle>`);
  chart.innerHTML = `${grid.join('')}<polyline points="${line}"/>${dots.join('')}`;
}

export function wire_weight_tracker(panel) {
  const form = panel.querySelector('form');
  const fields = form.elements;
  const status = panel.querySelector('#weight-status');
  const trend = panel.querySelector('#weight-trend');
  const latest = panel.querySelector('#weight-latest');
  const chart = panel.querySelector('#weight-chart');
  const history = panel.querySelector('details');
  let entries = [];
  let points = [];
  let unit = 'lbs';
  let timezone;

  function render() {
    points = weight_series(entries, unit);
    trend.hidden = history.hidden = !entries.length;
    if (!entries.length) {
      chart.replaceChildren();
      history.querySelector('ul').replaceChildren();
      latest.textContent = '';
      return;
    }
    const last = points.at(-1);
    latest.innerHTML = `<strong>${last.weight_label}</strong> · ${last.date_label}`;
    chart.setAttribute('aria-label', `Weight over time in ${unit}. All readings are listed in History.`);
    draw_chart(chart, points);
    history.querySelector('ul').innerHTML = points.slice().reverse().map((point) => `
      <li>
        <time datetime="${point.entry_date}">${point.date_label}</time>
        <strong>${point.weight_label}</strong>
        <button type="button" class="button button-ghost" data-remove="${point.id}">Delete</button>
      </li>`).join('');
  }

  new ResizeObserver(() => draw_chart(chart, points)).observe(chart);

  async function update(message, action) {
    if (form.inert) return;
    form.inert = history.inert = true;
    status.classList.remove('is-error');
    status.textContent = message;
    try {
      await action();
      render();
      status.textContent = entries.length ? '' : 'Log your first weight to start the chart.';
    } catch (error) {
      status.classList.add('is-error');
      status.textContent = error.message;
    } finally {
      form.inert = history.inert = false;
    }
  }

  function reset_form() {
    fields.entry_date.value = local_date_time(timezone).date;
    fields.weight.value = '';
    fields.unit.value = unit;
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    update('Saving weight…', async () => {
      const entry = await weight_api.create({
        entry_date: fields.entry_date.value,
        weight_kg: fields.weight.valueAsNumber * KG_PER_UNIT[fields.unit.value],
      });
      entries.push(entry);
      entries.sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.id - b.id);
      reset_form();
    });
  };

  history.onclick = (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    const point = points.find((item) => item.id === Number(button.dataset.remove));
    if (!window.confirm(`Delete ${point.weight_label} from ${point.date_label}?`)) return;
    update('Deleting weight…', async () => {
      await weight_api.delete(point.id);
      entries = entries.filter((item) => item.id !== point.id);
    });
  };

  return {
    configure(weight_unit, app_timezone) {
      timezone = app_timezone;
      unit = weight_unit;
      if (!fields.weight.value) fields.unit.value = unit;
      render();
    },
    open() {
      if (!fields.weight.value) reset_form();
      return update('Loading weights…', async () => {
        entries = await weight_api.list();
      });
    },
  };
}
