# LifeBuddy Calendar

This first-pass calendar adds a D1-backed Calendar view to the existing LifeBuddy Pages app.

## D1 Setup

Run the migration in the Cloudflare D1 SQL console after the earlier LifeBuddy migrations:

- `migrations/0004_calendar.sql`

The migration creates:

- `calendar_days`
- `calendar_entries`

It also seeds a small rerunnable itinerary-inspired sample dataset with `INSERT OR IGNORE`. The sample includes a no-location prep day, travel days, transport entries, lodging entries, consecutive days in the same location, and location transitions such as Hanoi, Hue, Da Nang to Ho Chi Minh City, Sydney, and Auckland.

## API

Calendar data is loaded from:

```text
GET /api/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD
```

The endpoint returns only dates that have calendar data or relevant todos. The frontend still renders every calendar cell in the requested months.

## Current Scope

- D1-backed calendar days and entries.
- Infinite month scrolling in the web UI.
- Deterministic location-based day coloring.
- Todos shown on calendar dates by `due_date`, `due_at`, or `do_at`.
- Cancelled todos are excluded.
- Existing To-Do Planner, Add Task modal, tags, and countdowns remain unchanged.

## Non-Goals

- No calendar editing yet.
- No recurring calendar entries.
- No external calendar sync.
- No advanced location normalization.
- No finance/budget logic from `adventure-calendar`.
- No JSON itinerary loading from `adventure-calendar`.
- No day editor complexity from `adventure-calendar`.
