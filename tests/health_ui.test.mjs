import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  apply_exercise_defaults_to_item,
  builder_sections_from_blocks,
  builder_blocks_from_workout,
  can_move_item_down,
  can_move_item_up,
  can_move_section_down,
  can_move_section_up,
  default_workout_ref_block,
  exercise_target_fields,
  format_duration_seconds,
  format_single_block_summary,
  format_workout_item_target,
  format_workout_summary_lines,
  health_load_error_message,
  item_row_action_buttons,
  item_target_validation_message,
  move_builder_section,
  move_item_within_list,
  parse_duration_input,
  parse_signed_duration_delta,
  render_selected_workout_ref_card,
  section_action_buttons,
  render_unresolved_workout_ref_picker,
  saved_workout_card_html,
  scheduled_workout_card_html,
  scheduled_workout_meta,
  scheduled_workout_preview_model,
  toggle_workout_card,
  upsert_saved_workout,
  workout_from_store,
  workout_preview_html,
} from '../public/js/health.js';
import { weight_series } from '../public/js/weight.js';

test('weight points preserve day gaps across daylight saving and convert without changing stored kg', () => {
  const entries = [
    { entry_date: '2026-03-07', weight_kg: 81.646626 },
    { entry_date: '2026-03-08', weight_kg: 81 },
    { entry_date: '2026-03-11', weight_kg: 80 },
    { entry_date: '2026-03-11', weight_kg: 80.4 },
  ];
  const points = weight_series(entries, 'lbs');
  assert.deepEqual(points.map(({ day }) => day - points[0].day), [0, 1, 4, 4]);
  assert.equal(points[0].weight_label, '180 lbs');
  assert.equal(weight_series(entries, 'kg')[0].value, 81.646626);
});

test('fitness duration parsing accepts friendly deterministic inputs', () => {
  assert.equal(parse_duration_input('30s'), 30);
  assert.equal(parse_duration_input('30 sec'), 30);
  assert.equal(parse_duration_input('9'), 540);
  assert.equal(parse_duration_input('5'), 300);
  assert.equal(parse_duration_input('9:00'), 540);
  assert.equal(parse_duration_input('5:00'), 300);
  assert.equal(parse_duration_input('1:30'), 90);
  assert.equal(parse_duration_input('90 seconds'), 90);
  assert.equal(parse_duration_input('45 min'), 2700);
  assert.equal(parse_duration_input('45 minutes'), 2700);
  assert.equal(parse_signed_duration_delta('-3:00'), -180);
  assert.equal(parse_signed_duration_delta('+0:30'), 30);
  assert.equal(parse_signed_duration_delta('-30s'), -30);
  assert.equal(parse_signed_duration_delta('+2m'), 120);
  assert.equal(format_duration_seconds(300), '5:00');
  assert.equal(format_duration_seconds(540), '9:00');
  assert.equal(format_duration_seconds(60), '1:00');
  assert.throws(() => parse_duration_input('0'));
  assert.throws(() => parse_duration_input('1:99'));
});

test('fitness preview formatting handles singles, groups, and item-level sets', () => {
  const bench = { exercise_name: 'Bench Press', reps: 8, sets: 3 };
  const bag = { exercise_name: 'Heavy Bag', duration_seconds: 300, sets: 1 };
  const pushup = { exercise_name: 'Push-Up', reps: 25, sets: 2 };
  const run = { exercise_name: 'Run', distance_value: 8, distance_unit: 'km', sets: 1 };
  const plank = { exercise_name: 'Plank', duration_seconds: 30, reps: 3, sets: 1 };

  assert.equal(format_single_block_summary({ block_type: 'single', items: [bench] }), 'Bench Press — 3 sets × 8 reps');
  assert.equal(format_single_block_summary({ block_type: 'single', items: [bag] }), 'Heavy Bag — 5:00');
  assert.equal(format_single_block_summary({ block_type: 'single', items: [run] }), 'Run — 8 km');
  assert.equal(format_workout_item_target(bag, { show_sets: true }), '5:00 Heavy Bag');
  assert.equal(format_workout_item_target(pushup, { show_sets: true }), '2 sets × 25 Push-Up');
  assert.equal(format_workout_item_target(plank, { show_sets: true }), '3 reps × 0:30 Plank');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -180, sets: 1 }],
  }, { repeat_count: 3 }), 'Jump Rope — 9:00 → 6:00 → 3:00');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Pushups', reps: 30, reps_delta: -5, sets: 1 }],
  }, { repeat_count: 3 }), 'Pushups — 30 reps → 25 reps → 20 reps');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Run', distance_value: 3, distance_unit: 'km', distance_delta_value: 0.5, sets: 1 }],
  }, { repeat_count: 3 }), 'Run — 3 km → 3.5 km → 4 km');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -30, sets: 1 }],
  }, { repeat_count: 8 }), 'Jump Rope — 9:00, Δ -0:30/set');

  assert.deepEqual(format_workout_summary_lines({
    blocks: [
      { block_type: 'single', items: [bench] },
      {
        block_type: 'group',
        name: 'Heavy Bag Circuit',
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [bag, pushup, run, plank],
      },
      {
        block_type: 'group',
        name: 'Jump Rope Ladder',
        variation_mode: 'rounds',
        repeat_count: 2,
        rounds: [
          { round_number: 1, items: [{ exercise_name: 'Jump Rope', duration_seconds: 540, sets: 1 }] },
          { round_number: 2, items: [{ exercise_name: 'Jump Rope', duration_seconds: 360, sets: 1 }] },
        ],
      },
    ],
  }), [
    'Exercises',
    'Bench Press — 3 sets × 8 reps',
    '3 rounds of Heavy Bag Circuit',
    '5:00 Heavy Bag',
    '2 sets × 25 Push-Up',
    '8 km Run',
    '3 reps × 0:30 Plank',
    'Round 1',
    '9:00 Jump Rope',
    'Round 2',
    '6:00 Jump Rope',
  ]);
});

test('fitness preview formatting handles included workout references', () => {
  const block = default_workout_ref_block();
  assert.equal(block.block_type, 'workout_ref');
  assert.equal(block.referenced_workout_id, '');
  assert.deepEqual(block.items, []);

  const calisthenics = {
    id: 1,
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: 'Calisthenics Circuit',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_name: 'Push-Up', reps: 25, sets: 1 },
        { exercise_name: 'Bodyweight Squat', reps: 40, sets: 1 },
      ],
    }],
  };
  assert.deepEqual(format_workout_summary_lines({
    id: 2,
    name: 'Bodyweight Maintenance',
    blocks: [{
      block_type: 'workout_ref',
      referenced_workout_id: 1,
      referenced_workout_name: 'Calisthenics',
      included_workout: calisthenics,
    }],
  }), [
    'Calisthenics',
    '  3 rounds of Calisthenics Circuit',
    '  25 Push-Up',
    '  40 Bodyweight Squat',
  ]);

  assert.deepEqual(format_workout_summary_lines({
    id: 1,
    name: 'Corrupted',
    blocks: [{
      block_type: 'workout_ref',
      referenced_workout_id: 1,
      referenced_workout_name: 'Corrupted',
      included_workout: { id: 1, name: 'Corrupted', blocks: [] },
    }],
  }), [
    'Corrupted',
    '  Circular workout reference.',
  ]);
});

test('fitness preview html keeps simple single-exercise workouts minimal', () => {
  const html = workout_preview_html({
    name: 'Calisthenics',
    blocks: [
      { block_type: 'single', items: [{ exercise_name: 'Fist Push-Ups', reps: 25, sets: 1 }] },
      { block_type: 'single', items: [{ exercise_name: 'Squats', reps: 40, sets: 1 }] },
      { block_type: 'single', items: [{ exercise_name: 'Dead Hang Pull-Ups', reps: 5, sets: 1 }] },
    ],
  });

  assert.match(html, /Calisthenics/);
  assert.match(html, /Fist Push-Ups — 25 reps/);
  assert.match(html, /Squats — 40 reps/);
  assert.match(html, /Dead Hang Pull-Ups — 5 reps/);
  assert.doesNotMatch(html, /Single Exercise/);
  assert.doesNotMatch(html, /Block 1/);
});

test('fitness preview html preserves mixed workout order with compact groups and includes', () => {
  const html = workout_preview_html({
    name: 'Otto Lake Conditioning',
    blocks: [
      {
        block_type: 'workout_ref',
        referenced_workout_id: 1,
        referenced_workout_name: 'Calisthenics',
      },
      { block_type: 'single', items: [{ exercise_name: 'Road Run', distance_value: 8, distance_unit: 'km', sets: 1 }] },
      {
        block_type: 'group',
        name: 'Tire Dummy Rounds',
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [
          { exercise_name: 'Tire Dummy', duration_seconds: 180, sets: 1 },
          { exercise_name: 'Heavy Bag', duration_seconds: 300, sets: 1 },
        ],
      },
      {
        block_type: 'workout_ref',
        referenced_workout_id: 2,
        referenced_workout_name: 'Isometrics',
      },
    ],
  });

  const include_index = html.indexOf('Calisthenics');
  const run_index = html.indexOf('Road Run — 8 km');
  const group_index = html.indexOf('Tire Dummy Rounds · 3 rounds');
  const second_include_index = html.indexOf('Isometrics');
  assert.ok(include_index > -1);
  assert.ok(run_index > include_index);
  assert.ok(group_index > run_index);
  assert.ok(second_include_index > group_index);
  assert.match(html, /Tire Dummy — 3:00/);
  assert.match(html, /Heavy Bag — 5:00/);
  assert.doesNotMatch(html, /Include: Calisthenics/);
  assert.doesNotMatch(html, /Include: Isometrics/);
  assert.doesNotMatch(html, /Single Exercise/);
});

test('fitness preview html renders repeat exercise lists without collapsing named groups', () => {
  const repeated_html = workout_preview_html({
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 },
        { exercise_name: 'Fist Push-Ups', reps: 25, sets: 1 },
      ],
    }],
  });
  assert.match(repeated_html, /Exercises · 3 sets/);
  assert.match(repeated_html, /Bodyweight Squats — 40 reps/);
  assert.doesNotMatch(repeated_html, /3 rounds of Group/);

  const named_group_html = workout_preview_html({
    name: 'Conditioning',
    blocks: [{
      block_type: 'group',
      name: 'Heavy Bag Circuit',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [{ exercise_name: 'Heavy Bag', duration_seconds: 300, sets: 1 }],
    }],
  });
  assert.match(named_group_html, /Heavy Bag Circuit · 3 rounds/);
  assert.doesNotMatch(named_group_html, /Exercises · 3 sets/);
});

test('saved workout preview body omits duplicate workout title', () => {
  const html = workout_preview_html({
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [{ exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 }],
    }],
  }, { show_title: false });

  assert.doesNotMatch(html, /fitness-preview__title/);
  assert.doesNotMatch(html, /Calisthenics/);
  assert.match(html, /Exercises · 3 sets/);
});

test('saved workout card renders collapsed with edit and delete available', () => {
  const html = saved_workout_card_html({
    id: 12,
    name: 'Calisthenics',
    notes: 'Morning work',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -180, sets: 1 },
        { exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 },
      ],
    }],
  });

  assert.match(html, /Calisthenics/);
  assert.match(html, /Morning work/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /data-fitness-card-body hidden/);
  assert.match(html, />Expand</);
  assert.match(html, />Edit</);
  assert.match(html, />Delete</);
  assert.match(html, /Exercises · 3 sets/);
  assert.match(html, /Jump Rope — 9:00 → 6:00 → 3:00/);
  assert.doesNotMatch(html, /fitness-preview__title/);
});

test('scheduled workout card renders collapsed with formatted workout details', () => {
  const item = {
    id: 7,
    workout_id: 12,
    workout_name: 'Otto Lake Workout #1',
    scheduled_date: '2026-06-20',
    start_time: '09:00',
    end_time: '12:00',
    duration_minutes: 180,
    notes: 'Bring water',
    summary: 'Exercises; Road Run — 8 km; Calisthenics; Exercises · 3 sets',
    workout: {
      id: 12,
      name: 'Otto Lake Workout #1',
      blocks: [
        { block_type: 'single', items: [{ exercise_name: 'Road Run', distance_value: 8, distance_unit: 'km', sets: 1 }] },
        {
          block_type: 'workout_ref',
          referenced_workout_id: 1,
          referenced_workout_name: 'Calisthenics',
          included_workout: {
            id: 1,
            name: 'Calisthenics',
            blocks: [{
              block_type: 'group',
              name: null,
              variation_mode: 'repeat',
              repeat_count: 3,
              items: [
                { exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -180, sets: 1 },
                { exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 },
              ],
            }],
          },
        },
      ],
    },
  };
  const html = scheduled_workout_card_html(item);

  assert.equal(scheduled_workout_meta(item), '2026-06-20 · 9:00 AM-12:00 PM');
  assert.equal(scheduled_workout_preview_model(item).name, 'Otto Lake Workout #1');
  assert.match(html, /Otto Lake Workout #1/);
  assert.match(html, /180 min/);
  assert.match(html, /2026-06-20 · 9:00 AM-12:00 PM/);
  assert.match(html, /Bring water/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /data-fitness-action="edit-scheduled-workout"/);
  assert.match(html, /data-fitness-action="delete-scheduled-workout"/);
  assert.match(html, /data-scheduled-workout-id="7"/);
  assert.match(html, /data-fitness-card-body hidden/);
  assert.match(html, /Road Run — 8 km/);
  assert.match(html, /Calisthenics/);
  assert.match(html, /Jump Rope — 9:00 → 6:00 → 3:00/);
  assert.doesNotMatch(html, /Exercises; Road Run/);
  assert.doesNotMatch(html, /Include: Calisthenics/);
});

test('workout card toggle flips aria state and hidden body', () => {
  const body = { hidden: true };
  const class_state = { expanded: false, toggle(_name, value) { this.expanded = value; } };
  const card = { querySelector: () => body, classList: class_state };
  const attributes = { 'aria-expanded': 'false' };
  const button = {
    textContent: 'Expand',
    closest: () => card,
    getAttribute: (name) => attributes[name],
    setAttribute: (name, value) => { attributes[name] = value; },
  };

  assert.equal(toggle_workout_card(button), true);
  assert.equal(attributes['aria-expanded'], 'true');
  assert.equal(button.textContent, 'Collapse');
  assert.equal(body.hidden, false);
  assert.equal(class_state.expanded, true);

  assert.equal(toggle_workout_card(button), true);
  assert.equal(attributes['aria-expanded'], 'false');
  assert.equal(button.textContent, 'Expand');
  assert.equal(body.hidden, true);
  assert.equal(class_state.expanded, false);
});

test('selected workout_ref builder card uses title preview without dropdown noise', () => {
  const block = { block_type: 'workout_ref', referenced_workout_id: 1 };
  const store = {
    workout_blocks: [block],
    workouts: [{
      id: 1,
      name: 'Calisthenics',
      blocks: [{
        block_type: 'group',
        name: null,
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [
          { exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -180, sets: 1 },
          { exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 },
          { exercise_name: 'Fist Push-Ups', reps: 25, sets: 1 },
        ],
      }],
    }],
  };

  const html = render_selected_workout_ref_card(store, block, 0);
  assert.match(html, /Calisthenics/);
  assert.match(html, /Exercises · 3 sets/);
  assert.match(html, /Jump Rope — 9:00 → 6:00 → 3:00/);
  assert.match(html, /Bodyweight Squats — 40 reps/);
  assert.match(html, /aria-label="Move included workout up"/);
  assert.match(html, /aria-label="Move included workout down"/);
  assert.match(html, /aria-label="Remove included workout"/);
  assert.doesNotMatch(html, />Included workout</i);
  assert.doesNotMatch(html, /<select/);
  assert.doesNotMatch(html, />Include</);
});

test('unresolved workout_ref builder card keeps a compact picker', () => {
  const block = default_workout_ref_block();
  const store = {
    editing_workout_id: '',
    workout_blocks: [block],
    workouts: [
      { id: 1, name: 'Calisthenics', blocks: [] },
      { id: 2, name: 'Isometrics', blocks: [] },
    ],
  };

  const html = render_unresolved_workout_ref_picker(store, block, 0);
  assert.match(html, /Choose workout/);
  assert.match(html, /<select/);
  assert.match(html, /Calisthenics/);
  assert.match(html, /Isometrics/);
});

test('missing workout_ref builder card warns without showing picker', () => {
  const block = {
    block_type: 'workout_ref',
    referenced_workout_id: 99,
    referenced_workout_name: 'Archived Calisthenics',
  };
  const store = { workout_blocks: [block], workouts: [] };

  const html = render_selected_workout_ref_card(store, block, 0);
  assert.match(html, /Archived Calisthenics/);
  assert.match(html, /This included workout could not be found/);
  assert.match(html, /aria-label="Remove included workout"/);
  assert.doesNotMatch(html, /<select/);
});

test('fitness builder can hydrate saved workout blocks for editing', () => {
  const blocks = builder_blocks_from_workout({
    name: 'Mixed',
    blocks: [
      { block_type: 'single', items: [{ exercise_id: 1, reps: 25, sets: 1 }] },
      {
        block_type: 'group',
        name: null,
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [{ exercise_id: 2, reps: 40, sets: 1 }],
      },
      {
        block_type: 'group',
        name: 'Jump Rope Ladder',
        variation_mode: 'rounds',
        repeat_count: 2,
        rounds: [
          { round_number: 1, items: [{ exercise_id: 3, duration_seconds: 540, sets: 1 }] },
          { round_number: 2, items: [{ exercise_id: 3, duration_seconds: 360, sets: 1 }] },
        ],
      },
      { block_type: 'workout_ref', referenced_workout_id: 9, referenced_workout_name: 'Archived Include' },
    ],
  });

  assert.deepEqual(blocks.map((block) => [block.block_type, block.name, block.variation_mode, block.repeat_count]), [
    ['single', '', 'repeat', 1],
    ['group', '', 'repeat', 3],
    ['group', 'Jump Rope Ladder', 'rounds', 2],
    ['workout_ref', '', 'repeat', 1],
  ]);
  assert.equal(blocks[0].items[0].reps_text, '25');
  assert.equal(blocks[1].items[0].reps_text, '40');
  assert.equal(blocks[2].rounds[0].items[0].duration_text, '9:00');
  assert.equal(blocks[3].referenced_workout_id, 9);
  assert.equal(blocks[3].referenced_workout_name, 'Archived Include');
});

test('fitness page layout removes live preview and places schedule before saved workouts', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /Live Preview/);
  assert.doesNotMatch(html, /fitness-live-preview/);
  assert.ok(html.indexOf('fitness-schedule-title') < html.indexOf('fitness-saved-title'));
  assert.match(html, /id="fitness-add-single-block">Add exercise/);
  assert.match(html, /id="fitness-add-workout-ref-block">Add existing workout/);
  assert.doesNotMatch(html, /fitness-add-group-block/);
  assert.doesNotMatch(html, />Add group</);
  assert.match(css, /\.fitness-builder-actions\s*\{[^}]*position: sticky;/s);
  assert.match(html, /id="fitness-workout-submit">Save workout/);
  assert.match(html, /id="fitness-cancel-edit"/);
  assert.match(html, /name="show_delta"/);
  assert.match(html, /name="default_duration_text" type="text" inputmode="text"/);
  assert.match(html, /name="default_duration_delta_text" type="text" inputmode="text"/);
});

test('fitness workout store serializes list-level sets as repeat groups', () => {
  const store = {
    exercises: [
      { id: 1, name: 'Bodyweight Squats', show_reps: true, show_duration: false, show_distance: false, show_sets: false },
      { id: 2, name: 'Fist Push-Ups', show_reps: true, show_duration: false, show_distance: false, show_sets: false },
    ],
    saved_workouts: [],
    workout_blocks: [
      {
        block_type: 'single',
        exercise_list_sets: '3',
        items: [{ exercise_id: 1, reps_text: '40', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 2, reps_text: '25', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 }],
      },
    ],
  };

  assert.deepEqual(workout_from_store(store, null).blocks, [{
    block_type: 'group',
    name: null,
    repeat_count: 3,
    variation_mode: 'repeat',
    items: [
      { exercise_id: 1, exercise_name: 'Bodyweight Squats', reps: 40, duration_seconds: null, distance_value: null, distance_unit: null, reps_delta: null, duration_delta_seconds: null, distance_delta_value: null, sets: 1 },
      { exercise_id: 2, exercise_name: 'Fist Push-Ups', reps: 25, duration_seconds: null, distance_value: null, distance_unit: null, reps_delta: null, duration_delta_seconds: null, distance_delta_value: null, sets: 1 },
    ],
  }]);

  store.workout_blocks[0].exercise_list_sets = '0';
  assert.throws(() => workout_from_store(store, null), /Exercise list sets must be a positive integer/);

  const group_store = {
    exercises: store.exercises,
    saved_workouts: [],
    workout_blocks: [{
      block_type: 'group',
      name: null,
      repeat_count: '2',
      variation_mode: 'repeat',
      items: [
        { exercise_id: 1, reps_text: '40', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 },
        { exercise_id: 2, reps_text: '25', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 },
      ],
    }],
  };
  assert.equal(workout_from_store(group_store, null).blocks[0].repeat_count, 2);
  group_store.workout_blocks[0].repeat_count = '0';
  assert.throws(() => workout_from_store(group_store, null), /Exercise list sets must be a positive integer/);
});

test('fitness workout store serializes and validates delta targets', () => {
  const store = {
    exercises: [
      { id: 1, name: 'Jump Rope', show_reps: false, show_duration: true, show_distance: false, show_sets: false, show_delta: true },
      { id: 2, name: 'Pushups', show_reps: true, show_duration: false, show_distance: false, show_sets: false, show_delta: true },
      { id: 3, name: 'Run', show_reps: false, show_duration: false, show_distance: true, show_sets: false, show_delta: true, default_distance_unit: 'km' },
    ],
    workouts: [],
    workout_blocks: [
      {
        block_type: 'single',
        exercise_list_sets: '3',
        items: [{ exercise_id: 1, duration_text: '9:00', duration_delta_text: '-3:00', distance_unit: 'km', sets: 1 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 2, reps_text: '30', reps_delta_text: '-5', distance_unit: 'km', sets: 1 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 3, distance_value_text: '3', distance_unit: 'km', distance_delta_value_text: '0.5', sets: 1 }],
      },
    ],
  };

  assert.deepEqual(workout_from_store(store, null).blocks[0].items.map((item) => [
    item.exercise_name,
    item.duration_seconds,
    item.duration_delta_seconds,
    item.reps,
    item.reps_delta,
    item.distance_value,
    item.distance_delta_value,
  ]), [
    ['Jump Rope', 540, -180, null, null, null, null],
    ['Pushups', null, null, 30, -5, null, null],
    ['Run', null, null, null, null, 3, 0.5],
  ]);

  store.workout_blocks[0].items[0].duration_delta_text = '-5:00';
  assert.throws(() => workout_from_store(store, null), /Duration delta makes an effective target non-positive/);
});

test('fitness builder sections collapse adjacent single blocks for section controls', () => {
  const blocks = [
    { block_type: 'single', items: [{ exercise_id: 1 }] },
    { block_type: 'single', items: [{ exercise_id: 2 }] },
    { block_type: 'workout_ref', referenced_workout_id: 9 },
    { block_type: 'group', name: 'Heavy Bag Circuit', variation_mode: 'repeat', items: [] },
    { block_type: 'single', items: [{ exercise_id: 3 }] },
  ];
  const sections = builder_sections_from_blocks(blocks);

  assert.deepEqual(sections.map((section) => [section.type, section.start_index, section.end_index]), [
    ['single_run', 0, 2],
    ['workout_ref', 2, 3],
    ['group', 3, 4],
    ['single_run', 4, 5],
  ]);
  assert.equal(can_move_section_up(sections, 0), false);
  assert.equal(can_move_section_down(sections, 0), true);
  assert.equal(can_move_section_up(sections, 3), true);
  assert.equal(can_move_section_down(sections, 3), false);
});

test('fitness exercise section controls expose section-level up and down states', () => {
  const store = {
    workout_blocks: [
      { block_type: 'single', items: [{ exercise_id: 1 }] },
      { block_type: 'workout_ref', referenced_workout_id: 9 },
      { block_type: 'single', items: [{ exercise_id: 2 }] },
    ],
  };

  const first_controls = section_action_buttons(store, 0, {
    up: 'Move exercise section up',
    down: 'Move exercise section down',
  }, { show_remove: false });
  const last_controls = section_action_buttons(store, 2, {
    up: 'Move exercise section up',
    down: 'Move exercise section down',
  }, { show_remove: false });

  assert.match(first_controls, /aria-label="Move exercise section up"/);
  assert.match(first_controls, /aria-label="Move exercise section down"/);
  assert.match(first_controls, /data-fitness-action="move-block-up"[^>]*disabled/);
  assert.doesNotMatch(first_controls, /data-fitness-action="move-block-down"[^>]*disabled/);
  assert.doesNotMatch(first_controls, /data-fitness-action="remove-block"/);
  assert.doesNotMatch(last_controls, /data-fitness-action="move-block-up"[^>]*disabled/);
  assert.match(last_controls, /data-fitness-action="move-block-down"[^>]*disabled/);
});

test('fitness section reorder moves an adjacent-single exercise section as one unit', () => {
  const store = {
    workout_blocks: [
      { block_type: 'single', items: [{ exercise_id: 1, distance_unit: 'km' }] },
      { block_type: 'workout_ref', referenced_workout_id: 20 },
      {
        block_type: 'single',
        exercise_list_sets: '3',
        items: [{ exercise_id: 2, reps_text: '25', reps_delta_text: '-5', distance_unit: 'km' }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 3, duration_text: '1:30', duration_delta_text: '0:10', distance_unit: 'km' }],
      },
    ],
  };

  assert.equal(move_builder_section(store, 2, -1), true);

  assert.deepEqual(store.workout_blocks.map((block) => block.block_type), ['single', 'group', 'workout_ref']);
  assert.equal(store.workout_blocks[1].variation_mode, 'repeat');
  assert.equal(store.workout_blocks[1].repeat_count, '3');
  assert.deepEqual(store.workout_blocks[1].items.map((item) => item.exercise_id), [2, 3]);
  assert.equal(store.workout_blocks[1].items[0].reps_delta_text, '-5');
  assert.equal(store.workout_blocks[1].items[1].duration_delta_text, '0:10');
  assert.equal(store.workout_blocks[0].exercise_list_sets, 1);
});

test('fitness section reorder preserves exercise section sets deltas and save order', () => {
  const store = {
    exercises: [
      { id: 1, name: 'Push-Ups', show_reps: true, show_duration: false, show_distance: false, show_sets: false, show_delta: true },
      { id: 2, name: 'Plank', show_reps: false, show_duration: true, show_distance: false, show_sets: false, show_delta: true },
      { id: 3, name: 'Road Run', show_reps: false, show_duration: false, show_distance: true, show_sets: false, show_delta: true },
    ],
    saved_workouts: [],
    workouts: [{ id: 20, name: 'Calisthenics', blocks: [] }],
    workout_blocks: [
      { block_type: 'workout_ref', referenced_workout_id: 20 },
      {
        block_type: 'group',
        name: null,
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [
          { exercise_id: 1, reps_text: '25', reps_delta_text: '-5', distance_unit: 'km', sets: 1 },
          { exercise_id: 2, duration_text: '1:30', duration_delta_text: '0:10', distance_unit: 'km', sets: 1 },
        ],
      },
      {
        block_type: 'group',
        name: 'Heavy Bag Circuit',
        variation_mode: 'repeat',
        repeat_count: 2,
        items: [{ exercise_id: 1, reps_text: '10', distance_unit: 'km', sets: 1 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 3, distance_value_text: '8', distance_delta_value_text: '0.5', distance_unit: 'km', sets: 1 }],
      },
    ],
  };

  assert.equal(move_builder_section(store, 1, 1), true);
  assert.deepEqual(store.workout_blocks.map((block) => block.block_type), ['workout_ref', 'group', 'group', 'single']);
  assert.equal(store.workout_blocks[2].name, null);
  assert.equal(store.workout_blocks[2].repeat_count, 3);
  assert.deepEqual(store.workout_blocks[2].items.map((item) => item.exercise_id), [1, 2]);
  assert.equal(store.workout_blocks[2].items[0].reps_delta_text, '-5');
  assert.equal(store.workout_blocks[2].items[1].duration_delta_text, '0:10');

  const workout = workout_from_store(store, null);
  assert.deepEqual(workout.blocks.map((block) => block.block_type), ['workout_ref', 'group', 'group', 'single']);
  assert.equal(workout.blocks[2].repeat_count, 3);
  assert.deepEqual(workout.blocks[2].items.map((item) => [item.exercise_name, item.reps_delta, item.duration_delta_seconds]), [
    ['Push-Ups', -5, null],
    ['Plank', null, 10],
  ]);
  assert.equal(workout.blocks[3].items[0].distance_unit, 'km');
  assert.equal(workout.blocks[3].items[0].distance_delta_value, 0.5);
});

test('fitness section reorder moves included workouts around whole exercise runs', () => {
  const store = {
    workout_blocks: [
      { block_type: 'single', items: [{ exercise_id: 1 }] },
      { block_type: 'single', items: [{ exercise_id: 2 }] },
      { block_type: 'workout_ref', referenced_workout_id: 9 },
    ],
  };

  assert.equal(move_builder_section(store, 2, -1), true);

  assert.deepEqual(store.workout_blocks.map((block) => block.block_type), ['workout_ref', 'group']);
  assert.deepEqual(store.workout_blocks[1].items.map((item) => item.exercise_id), [1, 2]);
});

test('fitness item reorder controls expose disabled edge states', () => {
  const block = {
    block_type: 'group',
    variation_mode: 'repeat',
    repeat_count: 3,
    items: [{ exercise_id: 1, reps_text: '25' }, { exercise_id: 2, reps_text: '40' }],
  };
  const store = { workout_blocks: [block] };
  const first_context = { block, items: block.items, block_index: 0, item_index: 0, round_index: null };
  const second_context = { block, items: block.items, block_index: 0, item_index: 1, round_index: null };

  assert.equal(can_move_item_up(store, first_context), false);
  assert.equal(can_move_item_down(store, first_context), true);
  assert.equal(can_move_item_up(store, second_context), true);
  assert.equal(can_move_item_down(store, second_context), false);

  const first_controls = item_row_action_buttons(store, first_context);
  const second_controls = item_row_action_buttons(store, second_context);
  assert.match(first_controls, /data-fitness-action="move-item-up"[^>]*disabled/);
  assert.doesNotMatch(first_controls, /data-fitness-action="move-item-down"[^>]*disabled/);
  assert.doesNotMatch(second_controls, /data-fitness-action="move-item-up"[^>]*disabled/);
  assert.match(second_controls, /data-fitness-action="move-item-down"[^>]*disabled/);
  assert.match(first_controls, /aria-label="Move exercise up"/);
  assert.match(first_controls, /aria-label="Move exercise down"/);
});

test('fitness item reorder swaps repeat group items and preserves item fields', () => {
  const first = {
    exercise_id: 1,
    reps_text: '30',
    reps_delta_text: '-5',
    duration_text: '',
    duration_delta_text: '',
    distance_value_text: '',
    distance_delta_value_text: '',
    distance_unit: 'km',
    sets: 1,
    notes: 'keep all fields',
  };
  const second = {
    exercise_id: 2,
    reps_text: '',
    reps_delta_text: '',
    duration_text: '9:00',
    duration_delta_text: '-3:00',
    distance_value_text: '',
    distance_delta_value_text: '',
    distance_unit: 'km',
    sets: 2,
    notes: 'also keep',
  };
  const block = {
    block_type: 'group',
    name: 'Heavy Bag Circuit',
    variation_mode: 'repeat',
    repeat_count: 3,
    items: [first, second],
  };
  const store = { workout_blocks: [block] };

  assert.equal(move_item_within_list(store, { block, items: block.items, block_index: 0, item_index: 0, round_index: null }, 1), true);

  assert.equal(block.name, 'Heavy Bag Circuit');
  assert.equal(block.repeat_count, 3);
  assert.equal(block.items[0], second);
  assert.equal(block.items[1], first);
  assert.equal(block.items[0].duration_delta_text, '-3:00');
  assert.equal(block.items[1].reps_delta_text, '-5');
});

test('fitness item reorder preserves simple exercise-list sets and block boundaries', () => {
  const group = {
    block_type: 'group',
    name: 'Boundary Group',
    variation_mode: 'repeat',
    repeat_count: 2,
    items: [{ exercise_id: 3, reps_text: '10', distance_unit: 'km', sets: 1 }],
  };
  const store = {
    exercises: [
      { id: 1, name: 'Bodyweight Squats', show_reps: true, show_duration: false, show_distance: false, show_sets: false },
      { id: 2, name: 'Fist Push-Ups', show_reps: true, show_duration: false, show_distance: false, show_sets: false },
      { id: 3, name: 'Boundary Exercise', show_reps: true, show_duration: false, show_distance: false, show_sets: false },
    ],
    saved_workouts: [],
    workout_blocks: [
      {
        block_type: 'single',
        exercise_list_sets: '3',
        items: [{ exercise_id: 1, reps_text: '40', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: 2, reps_text: '25', duration_text: '', distance_value_text: '', distance_unit: 'km', sets: 1 }],
      },
      group,
    ],
  };

  assert.equal(move_item_within_list(store, { block: store.workout_blocks[0], items: store.workout_blocks[0].items, block_index: 0, item_index: 0, round_index: null }, 1), true);
  assert.deepEqual(store.workout_blocks.map((block) => block.block_type), ['single', 'single', 'group']);
  assert.deepEqual(store.workout_blocks.slice(0, 2).map((block) => block.items[0].exercise_id), [2, 1]);
  assert.equal(store.workout_blocks[0].exercise_list_sets, '3');
  assert.equal(store.workout_blocks[1].exercise_list_sets, undefined);
  assert.equal(move_item_within_list(store, { block: store.workout_blocks[1], items: store.workout_blocks[1].items, block_index: 1, item_index: 0, round_index: null }, 1), false);
  assert.deepEqual(store.workout_blocks.map((block) => block.block_type), ['single', 'single', 'group']);

  const saved = workout_from_store(store, null);
  assert.deepEqual(saved.blocks[0].items.map((item) => item.exercise_name), ['Fist Push-Ups', 'Bodyweight Squats']);
  assert.equal(saved.blocks[0].repeat_count, 3);
});

test('fitness item reorder inside varied rounds only changes that round', () => {
  const block = {
    block_type: 'group',
    name: 'Jump Rope Ladder',
    variation_mode: 'rounds',
    repeat_count: 2,
    rounds: [
      {
        round_number: 1,
        items: [{ exercise_id: 1, duration_text: '9:00' }, { exercise_id: 2, reps_text: '25' }],
      },
      {
        round_number: 2,
        items: [{ exercise_id: 1, duration_text: '6:00' }, { exercise_id: 2, reps_text: '20' }],
      },
    ],
  };
  const store = { workout_blocks: [block] };
  const round_one_items = block.rounds[0].items;

  assert.equal(move_item_within_list(store, { block, items: round_one_items, block_index: 0, item_index: 0, round_index: 0 }, 1), true);

  assert.deepEqual(block.rounds[0].items.map((item) => item.exercise_id), [2, 1]);
  assert.deepEqual(block.rounds[1].items.map((item) => item.exercise_id), [1, 2]);
  assert.equal(can_move_item_up(store, { block, items: block.rounds[0].items, block_index: 0, item_index: 0, round_index: 0 }), false);
  assert.equal(can_move_item_down(store, { block, items: block.rounds[0].items, block_index: 0, item_index: 1, round_index: 0 }), false);
});

test('fitness saved workout preview reflects reordered item arrays', () => {
  const html = workout_preview_html({
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_name: 'Jump Rope', duration_seconds: 540, duration_delta_seconds: -180, sets: 1 },
        { exercise_name: 'Pull-Ups', reps: 5, sets: 1 },
      ],
    }],
  }, { show_title: false });

  assert.ok(html.indexOf('Jump Rope — 9:00 → 6:00 → 3:00') < html.indexOf('Pull-Ups — 5 reps'));
});

test('fitness preview formatter outputs required multi-target examples', () => {
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Road Run (hills)', duration_seconds: 300, sets: 1 }],
  }), 'Road Run (hills) — 5:00');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Road Run', distance_value: 8, distance_unit: 'km', sets: 1 }],
  }), 'Road Run — 8 km');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Road Run', distance_value: 8, distance_unit: 'km', duration_seconds: 300, sets: 1 }],
  }), 'Road Run — 5:00 / 8 km');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Plank', duration_seconds: 90, sets: 1 }],
  }), 'Plank — 1:30');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Plank', reps: 3, duration_seconds: 30, sets: 1 }],
  }), 'Plank — 3 reps × 0:30');
  assert.equal(format_single_block_summary({
    block_type: 'single',
    items: [{ exercise_name: 'Bench Press', reps: 8, sets: 3 }],
  }), 'Bench Press — 3 sets × 8 reps');
});

test('fitness group item formatter hides default sets and shows explicit sets', () => {
  assert.equal(format_workout_item_target({ exercise_name: 'Heavy Bag', duration_seconds: 300, sets: 1 }, { show_sets: true }), '5:00 Heavy Bag');
  assert.equal(format_workout_item_target({ exercise_name: 'Bodyweight Squats', reps: 40, sets: 1 }, { show_sets: true }), '40 Bodyweight Squats');
  assert.equal(format_workout_item_target({ exercise_name: 'Road Run', distance_value: 8, distance_unit: 'km', sets: 1 }, { show_sets: true }), '8 km Road Run');
  assert.equal(format_workout_item_target({ exercise_name: 'Plank', reps: 3, duration_seconds: 30, sets: 1 }, { show_sets: true }), '3 reps × 0:30 Plank');
  assert.equal(format_workout_item_target({ exercise_name: 'Push-Ups', reps: 25, sets: 2 }, { show_sets: true }), '2 sets × 25 Push-Ups');
  assert.equal(format_workout_item_target({ exercise_name: 'Plank', reps: 3, duration_seconds: 30, sets: 2 }, { show_sets: true }), '2 sets × 3 reps × 0:30 Plank');
});

test('fitness row validation flags missing target fields', () => {
  const exercise = { show_reps: true, show_duration: true, show_distance: true };
  assert.equal(item_target_validation_message({ reps_text: '', duration_text: '', distance_value_text: '' }, null), 'Choose or add an exercise.');
  assert.equal(item_target_validation_message({ reps_text: '', duration_text: '', distance_value_text: '' }, exercise), 'Add reps, duration, or distance.');
  assert.equal(item_target_validation_message({ reps_text: '25', duration_text: '', distance_value_text: '' }, exercise), '');
  assert.equal(item_target_validation_message({ reps_text: '', duration_text: '5:00', distance_value_text: '' }, exercise), '');
  assert.equal(item_target_validation_message({ reps_text: '', duration_text: '', distance_value_text: '3' }, exercise), '');
});

test('exercise config drives visible row fields and defaults', () => {
  const road_run = {
    id: 1,
    show_reps: false,
    show_duration: false,
    show_distance: true,
    show_sets: false,
    default_distance_value: null,
    default_distance_unit: 'km',
    default_sets: 1,
  };
  const bench = {
    id: 2,
    show_reps: true,
    show_duration: false,
    show_distance: false,
    show_sets: true,
    default_reps: 8,
    default_distance_unit: 'km',
    default_sets: 3,
  };
  const plank = {
    id: 3,
    show_reps: true,
    show_duration: true,
    show_distance: false,
    show_sets: false,
    default_reps: 3,
    default_duration_seconds: 30,
    default_distance_unit: 'km',
    default_sets: 1,
  };
  const jump_rope = {
    id: 4,
    show_reps: false,
    show_duration: true,
    show_distance: false,
    show_sets: false,
    show_delta: true,
    default_duration_seconds: 540,
    default_duration_delta_seconds: -180,
    default_distance_unit: 'km',
    default_sets: 1,
  };

  assert.deepEqual(exercise_target_fields(road_run), ['distance']);
  assert.deepEqual(exercise_target_fields(bench), ['reps', 'sets']);
  assert.deepEqual(exercise_target_fields(plank), ['reps', 'duration']);

  const run_item = apply_exercise_defaults_to_item({ reps_text: '9', duration_text: '5:00', distance_value_text: '', distance_unit: '', sets: 4 }, road_run);
  assert.deepEqual([run_item.reps_text, run_item.duration_text, run_item.distance_value_text, run_item.distance_unit, run_item.sets], ['', '', '', 'km', 1]);

  const bench_item = apply_exercise_defaults_to_item({ reps_text: '', duration_text: '', distance_value_text: '', distance_unit: '', sets: '' }, bench);
  assert.deepEqual([bench_item.reps_text, bench_item.sets, bench_item.distance_unit], ['8', 3, 'km']);

  const plank_item = apply_exercise_defaults_to_item({ reps_text: '', duration_text: '', distance_value_text: '', distance_unit: '', sets: '' }, plank);
  assert.deepEqual([plank_item.reps_text, plank_item.duration_text, plank_item.sets], ['3', '0:30', 1]);

  const preserved = apply_exercise_defaults_to_item({ reps_text: '5', duration_text: '', distance_value_text: '', distance_unit: '', sets: '' }, plank, { preserve_values: true });
  assert.deepEqual([preserved.reps_text, preserved.duration_text], ['5', '0:30']);

  const jump_item = apply_exercise_defaults_to_item({ duration_text: '', duration_delta_text: '', distance_unit: '', sets: '' }, jump_rope);
  assert.deepEqual([jump_item.duration_text, jump_item.duration_delta_text, jump_item.sets], ['9:00', '-3:00', 1]);
});

test('created workouts are inserted into saved workout state immediately', () => {
  assert.deepEqual(upsert_saved_workout([], { id: 2, name: 'Road Run' }).map((workout) => workout.name), ['Road Run']);
  assert.deepEqual(upsert_saved_workout([
    { id: 1, name: 'Strength' },
    { id: 2, name: 'Old Road Run' },
  ], { id: 2, name: 'Road Run' }).map((workout) => workout.name), ['Road Run', 'Strength']);
});

test('health load errors explain schema drift without hiding raw details', () => {
  assert.equal(
    health_load_error_message(new Error('D1_ERROR: no such column: show_reps at offset 65: SQLITE_ERROR')),
    'Unable to load Fitness. The database schema may need to be updated. Details: D1_ERROR: no such column: show_reps at offset 65: SQLITE_ERROR',
  );
  assert.equal(
    health_load_error_message(new Error('Network unavailable')),
    'Unable to load health: Network unavailable',
  );
});
