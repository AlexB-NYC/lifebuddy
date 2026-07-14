# LifeBuddy Telegram Journal

LifeBuddy accepts private Telegram bot messages and routes them deterministically into the right module. Routine Telegram parsing does not use an LLM.

## Routing Order

Telegram messages are handled in this order:

1. Slash commands, including unknown slash commands.
2. Pending follow-up flows such as AM/PM, timezone, list choice, or workout scheduling.
3. Workout scheduling commands such as `Workout 3 Saturday at 3pm`.
4. Finance commands such as `spent $5 on pizza` or `Borrowed $5 from Mom until Friday`.
5. Journal parsing.

This order keeps finance ledger entries in Finance and workouts in Fitness. They are not created as Journal entries.

Unknown slash commands stop at command routing:

```text
/testing
```

Response:

```text
Unknown command. Type /help for more info.
```

## Journal Entries And Notes

Journal is the primary container for time-delineated entries and timestamped notes.

Messages with no date, no time, no duration, no time range, and no action/reminder prefix become Notes:

```text
Saw an eagle near the trailhead
Call Mom
```

Messages with To-Do intent and no date, no time, no duration, no time range, and no time abstraction become general dateless To-Dos. They are saved without an `entry_date` and do not appear on the calendar. General To-Dos appear before dated Journal entries in the Journal list, oldest-created first.

```text
Need to call Mom
I need to call Mom
Remind me to pay rent
Remember to pack lunch
Don't forget to text Sam
todo clean garage
```

Messages with an explicit date, time, time abstraction, range, or duration become Journal entries:

```text
Call dentist tomorrow
Meeting Friday at 2pm
Meeting from 2pm to 3pm for work
Run for 90 minutes for fitness
Run for 1h 30m for fitness
```

## Commands

Supported commands:

```text
/help
/list
/list journal
/list entries
/list notes
/list expenses
/finances
/workouts
done 1
delete 1
```

Bare `/list` asks:

```text
What would you like to list?
1 - Journal
2 - Expenses
```

`/list todos` is not supported.

`done 1` operates on the most recently listed open Journal entries. Notes are not part of the normal done flow.

## Tags

Tags use the generic `tags` and `taggings` tables with `entity_type = 'journal_entry'` for Journal records.

Telegram-created Journal records parse tags from a final standalone `for` phrase when that phrase is not a duration:

```text
Need to call dentist for health
Call dentist for health
Run for 90 minutes for fitness
Meeting from 2pm to 3pm for work
```

Comma-separated tags are split. A redundant trailing `project` is dropped:

```text
Need to review plan for mountaineering project, personal fitness
```

Tags:

```text
mountaineering
personal fitness
```

Duration phrases after `for` are treated as durations, not tags:

```text
Run for 90 minutes for fitness
```

Duration: 90 minutes. Tag: `fitness`.

## Relative Dates And Times

Telegram To-Dos support deterministic relative due dates and elapsed due times. Calendar offsets use the app timezone and resolve from the current local calendar date:

```text
Need to do something in 10 days
Need to do something 10 days from now
Need to do something in 2 weeks
Need to do something day after tomorrow
Need to do something in 10 days at 3pm
```

Minute and hour offsets are elapsed time from when LifeBuddy receives the message, so they can cross midnight or daylight-saving transitions:

```text
Need to do something in 45 minutes
Need to do something in 3 hours
Need to do something in 1 hour 30 minutes
```

`for 3 hours` remains a duration. `in 3 hours` is a calculated due time.

## Durations And Ranges

Supported duration examples:

```text
for 2 hours
for two hours
for 90 minutes
for 1 hour 30 minutes
for 1h 30m
for 1.5 hours
for an hour
for half an hour
for thirty minutes
for 45 min
for all day
```

Supported time range examples:

```text
from 2pm to 3pm
from 2 to 3pm
from noon to 1:30pm
from Friday 2pm to 4pm
Friday from 2pm to 4pm
tomorrow from 9 to 10
```

Omitted AM/PM behavior is preserved:

- If the target day is today, LifeBuddy chooses the next occurrence.
- If the target day is not today and AM/PM is ambiguous, Telegram asks:

```text
AM or PM?
1 - AM
2 - PM
```

Replies are accepted by first character: `1`, `2`, `a`, or `p`.

## Finance

Finance parsing activates only when a message starts with a supported finance phrase followed by a valid money amount.

Examples:

```text
spent $5 on pizza
received $500 from paycheck
spent $9 on Bridgit Subscription for Finances
I borrowed $5 from Mom for School
Borrowed $5 from Mom at 5% APR until june 1st
Borrowed $1000 at $25 until next month
```

Borrowed messages with `until <due date>` create a loan: cash income on the borrowed date and a repayment expense on the due date. Supported due date examples include `Friday`, `next Friday`, `tomorrow`, `next month`, `30 days`, `6/1`, and `june 1st`.

Borrowed messages without `until` are treated as income, not as a loan:

```text
I borrowed $5 from Mom for School
Borrowed $5 for School
```

Finance records remain ledger entries and do not become Journal records.

## Workouts

Saved workouts can be listed and scheduled from Telegram:

```text
/workouts
Workout 3 Saturday at 3pm
Do workout #3 on Saturday at 3pm
```

Scheduled workouts remain Fitness records and appear on the calendar through the workout calendar integration. They do not become Journal records.

## Calendar Notes

Journal entries appear on the calendar grid by default. Notes always appear in the calendar day detail view.

Notes appear on the calendar grid only when `calendar.display_notes` is enabled in Settings. The default is off.

Notes can be made immutable with `journal.notes_immutable`. For this first pass, immutability means note editing is rejected by the API and disabled in the UI; it is not cryptographic proof.

## Duplicate Updates

Telegram webhook retries are de-duplicated by update/message identity so duplicate updates do not create duplicate Journal, Finance, or Workout records.
