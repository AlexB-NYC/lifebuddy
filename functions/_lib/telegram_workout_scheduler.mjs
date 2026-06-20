import { list_fitness_workouts } from './fitness_repository.mjs';

function clean_text(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export function is_workouts_command(text) {
  return /^\/workouts(?:@\w+)?$/i.test(clean_text(text));
}

export function is_workout_schedule_cancel(text) {
  return /^(?:c|cancel)$/i.test(clean_text(text));
}

export function parse_workout_schedule_message(text, { allow_bare_number = false } = {}) {
  const value = clean_text(text);
  if (!value) return { matched: false };

  const direct = value.match(/^(?:do\s+)?workout\s+#?(\d+)\b(.*)$/i);
  if (direct) {
    return {
      matched: true,
      workout_number: Number(direct[1]),
      date_time_text: clean_text(direct[2]),
      direct: true,
    };
  }

  if (!allow_bare_number) return { matched: false };
  const bare = value.match(/^#?(\d+)\b(.*)$/i);
  if (!bare) return { matched: false };
  return {
    matched: true,
    workout_number: Number(bare[1]),
    date_time_text: clean_text(bare[2]),
    direct: false,
  };
}

export async function get_numbered_saved_workouts(db, user_id) {
  return list_fitness_workouts(db, user_id);
}

export function workout_by_number(workouts = [], workout_number) {
  const index = Number(workout_number) - 1;
  return Number.isInteger(index) && index >= 0 ? workouts[index] || null : null;
}

export function format_numbered_saved_workouts_prompt(workouts = []) {
  if (!workouts.length) return 'No saved workouts yet.';
  const lines = workouts.map((workout, index) => `${index + 1} - ${workout.name}`);
  return [
    'Saved workouts:',
    ...lines,
    '',
    'Reply with a workout number and time, or C to cancel.',
  ].join('\n');
}

function format_date_label(date_string) {
  const [year, month, day] = String(date_string || '').split('-').map(Number);
  if (!year || !month || !day) return String(date_string || '');
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function format_time_label(time_string) {
  const [hour, minute] = String(time_string || '').split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return String(time_string || '');
  const date = new Date(Date.UTC(2026, 0, 1, hour, minute));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function scheduled_workout_confirmation(scheduled) {
  const name = scheduled?.workout_name || scheduled?.name || 'Workout';
  return [
    `Scheduled workout: ${name}`,
    `Date: ${format_date_label(scheduled?.scheduled_date)}, ${format_time_label(scheduled?.start_time)}`,
  ].join('\n');
}
