# LifeBuddy Calendar

The calendar is a D1-backed view inside the existing LifeBuddy Pages app.

## D1 Setup

Run the migrations in the Cloudflare D1 SQL console after the earlier LifeBuddy migrations:

- `migrations/0004_calendar.sql`
- `migrations/0005_remove_calendar_seed_data.sql`
- `migrations/0006_finances.sql` if you want projected finance balances on calendar days.
- `migrations/0011_user_settings.sql` if you want persisted appearance and calendar color settings.
- `migrations/0014_time_abstractions.sql` if you want configurable semantic Journal time windows such as `morning`, `lunch`, and custom aliases.
- `migrations/0021_journal_model.sql` to create `journal_entries` and migrate existing Todo rows into Journal entries.

`0004_calendar.sql` creates:

- `calendar_days`
- `calendar_entries`

`0005_remove_calendar_seed_data.sql` removes the temporary seed rows that shipped with the first calendar patch. The calendar now starts empty except for Journal entries and user-created calendar data.

`0011_user_settings.sql` creates a small key/value settings table used by the sidebar Settings menu.

`0014_time_abstractions.sql` creates user-scoped time abstractions used by Journal entries.

`0021_journal_model.sql` creates `journal_entries`, migrates existing Todo rows into Journal entries, and moves old Todo taggings to `entity_type = 'journal_entry'`.

For existing databases where the first calendar seed data was applied, the manual cleanup SQL is:

```sql
DELETE FROM calendar_entries WHERE id LIKE 'seed-cal-entry-%';
DELETE FROM calendar_days WHERE id LIKE 'seed-cal-day-%';
```

## API

Calendar data is loaded from:

```text
GET /api/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD
```

The endpoint returns only dates that have calendar data or relevant Journal entries. The frontend still renders every calendar cell in the requested months.

Day detail and mutation endpoints:

```text
GET /api/calendar/day?date=YYYY-MM-DD
PATCH /api/calendar/day?date=YYYY-MM-DD
POST /api/calendar/entries
```

The mutation endpoints return the refreshed day payload so the frontend can update the open modal and affected calendar cell without a full page reload.

## Current Scope

- D1-backed calendar days and entries.
- Infinite month scrolling in the web UI.
- User-configured calendar day background colors.
- Journal entries are shown on calendar dates by `entry_date`, `start_at`, or configured time abstraction metadata.
- Cancelled Journal entries are excluded.
- Notes are hidden from the calendar grid by default unless `calendar.display_notes` is enabled in Settings.
- Clicking a day opens a detail modal.
- The day modal shows a clickable location header, a combined "What's going on?" section for activities and Journal entries, collapsed Travel, Notes, and a quiet placeholder for Finance / Budget.
- Notes always appear in the day detail view for their local entry date.
- The Travel section contains Transport and Lodging subsections. Lodging includes both day-level lodging fields and lodging entries.
- The modal supports adding activities, travel, stays, and notes.
- Day cards can show projected default-bank-account finance balances from the Finances journal.
- Day cards also show daily finance totals from the default bank account: debit/spend totals in the bottom-left and credit/income totals in the bottom-right. Empty daily totals are hidden.
- Workouts, work shifts, and finance entries stay in their own modules and are not duplicated as Journal entries.

## Scroll and Refresh Model

`#calendar-view` is the only vertical calendar scroll container. Its passive scroll listener coalesces viewport work into one animation frame, and the calendar permits only one adjacent-range request at a time. Appends do not write `scrollTop`. Prepends measure `scrollTop` and `scrollHeight` only after fetching and rendering the new section, then compensate once by the inserted height while scroll anchoring is temporarily disabled on `#calendar-view`.

Routine data refreshes fetch the full mounted date span into detached results and repaint existing day cells without replacing mounted calendar sections. Day mutations update affected cells in place; drag-and-drop refreshes its source and destination dates together. A visible-day offset is preserved synchronously when an in-place repaint changes row heights above the viewport.

Previous, Next, and zoom changes are intentional structural resets. Each reset invalidates older range work, renders and positions the new range, and only then starts background lookahead. Returning from another module restores the saved visible-date anchor without rebuilding the calendar.

## Time Abstractions

The Settings modal's Calendar Config tab includes configurable time abstractions. Built-ins are created lazily per user:

- `morning` starts at `09:00` for 180 minutes.
- `afternoon` starts at `13:00` for 240 minutes.
- `evening` starts at `18:00` for 240 minutes.
- `lunch` starts at `12:00` for 60 minutes.

Each abstraction has aliases, a start time, duration, and enabled state. Custom abstractions can be added for phrases such as `commute` or `travel time`.

Journal entries created with an abstraction keep the semantic label in the UI, for example `Jun 15, 2026, morning (9:00 AM-12:00 PM)`. The countdown targets the window start before it begins, stays `Due now` during the configured window, and becomes overdue only after the window end.

Action/reminder-prefix Journal entries without an explicit date/time/duration use today's date in the configured app timezone and the default morning abstraction position.

## Calendar Colors

Calendar day-card backgrounds are controlled from the sidebar Settings menu:

- `Normal day` sets the default background for ordinary calendar days.
- `Work shift` sets the background for days with scheduled Work shifts.
- Location color rules apply only when the user explicitly adds a rule for a location name.

Location matching is intentionally simple: LifeBuddy trims the location name, collapses extra spaces, and compares it case-insensitively. Location display text is unchanged. There is no automatic hashing, geocoding, or fuzzy matching.

Day-card background priority is:

1. Work shift color when the day has a scheduled work shift.
2. Explicit location color rule when the displayed explicit/inherited location matches a saved rule.
3. Normal day color.
4. Theme fallback.

Default `Home` remains quiet and does not color every empty calendar cell unless a future settings/default-location system explicitly changes that behavior.

## Finance Totals

Calendar finance display uses the current default bank account and that account's currency. The top-right day-card amount is the projected balance through that date. The bottom day-card amounts are only that day's journal activity:

- Debits/expenses display as red `-$x.xx` totals in the lower-left corner.
- Credits/income display as green `+$x.xx` totals in the lower-right corner.
- Days without debit or credit activity leave those spots empty.

Recurring finance entries are included in daily totals, and skipped recurring occurrences are excluded.

## Default Location

Calendar days distinguish explicit and effective locations:

- `explicit_location` is the location stored directly on that date.
- `effective_location` is what LifeBuddy displays in the day-detail modal.

If a day has no explicit stored location, LifeBuddy looks backward to the most recent earlier day with a stored location and uses that as the effective location. That location carries forward on following dates until another explicit location is set. If no earlier location exists, the modal displays `Home`.

This `Home` fallback is temporary and should become configurable later.

The calendar grid shows explicit locations and inherited user-set locations. Those locations only affect day-card background color when a matching location color rule has been configured in Settings. Default `Home` stays quiet and does not color every empty calendar cell before the user has set a real location.

Click the location text in the day-detail modal to set or clear the explicit location for that date.

## Non-Goals

- No full edit/delete workflow yet.
- No recurring calendar entries.
- No external calendar sync.
- No advanced location normalization.
- No automatic location color assignment.
- No finance/budget logic ported from `adventure-calendar`; LifeBuddy finances use the D1 journal model documented in `docs/finances.md`.
- No JSON itinerary loading from `adventure-calendar`.

## Transport travel details

Transport entries continue to use the existing `calendar_entries` columns for the calendar anchor date, mode, visible origin/destination, and departure/arrival times. Flight-specific structured data is stored in `calendar_entries.details_json` as `details.travel`, including explicit departure and arrival dates, selected airport codes when available, and ordered layovers. The D1 schema is unchanged for this feature.

Travel time inputs accept canonical `HH:mm`, existing AM/PM shorthand, and compact numeric forms such as `0814`, `814`, `2154`, `814a`, and `814p`. Travel forms display the neutral placeholder `00:00`; empty fields are not prefilled with midnight, and saved values remain canonical 24-hour `HH:mm`.
