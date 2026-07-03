# LifeBuddy Finances

Finances is a first-pass personal finance system backed by Cloudflare D1 and a standard accounting journal model.

## D1 Setup

Run this migration in the Cloudflare D1 SQL console after the earlier LifeBuddy migrations:

- `migrations/0006_finances.sql`

The migration creates:

- `finance_accounts`
- `finance_journal_entries`
- `finance_journal_lines`
- `finance_recurring_templates`
- `finance_recurring_skips`
- `finance_recurring_occurrence_overrides`
- `finance_entry_edit_history`

Money is stored as integer cents. The UI and Telegram confirmations format cents as USD strings.

## Accounts

`finance_accounts` stores chart-of-accounts rows. Bank accounts are asset accounts where `is_bank_account = 1`.

LifeBuddy ensures these first-run accounts exist for the current MVP user:

- `Default Checking`
- `Uncategorized Expense`
- `Uncategorized Income`
- `Opening Balances Equity`
- `Loans Payable`
- `Loan Fees & Interest`

Only one bank account should be marked as the default for a user. Backend helpers unset other default bank accounts when a new default is selected.

## Journal Entries

One-off expenses and income are stored as balanced journal entries:

- Expense: debit expense account, credit bank account.
- Income: debit bank account, credit income account.

Journal entries must balance before they are saved.

## Loans

Loans are stored as two balanced finance journal entries:

- Borrowed date: debit the selected/default bank account and credit `Loans Payable`.
- Due date: debit `Loans Payable`, debit `Loan Fees & Interest` for any fee or interest, and credit the selected/default bank account for the total repayment.

This means projected balances increase on the borrowed date and decrease on the due date. Loan rows remain Finance records and do not become Journal entries or To-Dos.

The web finance form supports `Loan` as a one-off entry kind. Loans require an amount and due date. The lender defaults to `Loan` when omitted.

Interest / fee input supports:

- Fixed fees: `25`, `$25`, `2.95`
- Percentage charges: `5%`, `5 percent`, `5 pct`
- APR: `5% APR`, calculated as simple annual interest over the days between borrowed date and due date

## Recurring Entries

Recurring templates are not materialized infinitely. They expand deterministically inside requested date ranges.

Supported frequencies:

- daily
- weekly
- biweekly
- monthly
- yearly

Monthly and yearly repeats preserve the original day where possible and clamp to the last day of shorter months.

Recurring skips are stored in `finance_recurring_skips`. Skipping an occurrence removes it from journal lists and projected balances. Re-checking the occurrence removes the skip.

Single-occurrence recurring edits are stored as finite overrides in `finance_recurring_occurrence_overrides` and are rendered in place of the generated occurrence for that date. Overrides do not materialize the rest of the series.

## API

Accounts:

```text
GET /api/finance/accounts
POST /api/finance/accounts
PATCH /api/finance/accounts/:id
DELETE /api/finance/accounts/:id
```

Entries:

```text
GET /api/finance/entries?start=YYYY-MM-DD&end=YYYY-MM-DD
POST /api/finance/entries
GET /api/finance/entries/:id
PATCH /api/finance/entries/:id
GET /api/finance/entries/:id/history
DELETE /api/finance/entries/:id
```

Recurring:

```text
GET /api/finance/recurring
POST /api/finance/recurring
PATCH /api/finance/recurring/:id
DELETE /api/finance/recurring/:id
POST /api/finance/recurring/:id/skips
```

Balances:

```text
GET /api/finance/balances?start=YYYY-MM-DD&end=YYYY-MM-DD&account_id=optional
```

Projected balances use the selected or default bank account:

```text
initial balance + bank debits - bank credits through each date
```

Recurring generated occurrences are included. Skipped occurrences are excluded.

## Telegram

Telegram supports one-off finance entries and loan creation.

Expense examples:

- `spent $5 on pizza`
- `spent 12.50 at Starbucks`
- `spent $23.10 with groceries`

Income examples:

- `received $500 from paycheck`
- `got 20 from refund`
- `earned 75 from coaching`

Loan examples:

- `Borrowed $5 from Mom until Friday`
- `Borrowed $5 from Mom at 5% APR until june 1st`
- `I borrowed $1000 at $25 until next month`

Borrowed messages without `until` are treated as income:

- `I borrowed $5 from Mom for School`
- `Borrowed $5 for School`

Finance parsing activates when the message starts with `spent`, `received`, `got`, `earned`, `reconcile checking`, or `borrowed` / `I borrowed` followed by a valid money amount. Other messages continue through workout scheduling and Journal parsing.

## Edit History

Finance entry edits write audit rows to `finance_entry_edit_history`, including optional edit notes, before/after snapshots, and changed field names. History is available from entry detail/history endpoints for concrete journal entries and finite recurring occurrence overrides. List, Calendar, and day-detail payloads continue to return only the latest visible entry version.

## Web UI

The Finances view includes:

- Bank account list and add-account form.
- Default bank account control.
- One-off income/expense entry form.
- One-off loan form.
- Repeat toggle for recurring templates.
- Journal/upcoming list with generated recurring rows.
- Recurring occurrence skip checkboxes for the visible window.

## Calendar Integration

Calendar day cards fetch projected balances for the visible date window and display the default bank account balance in the day-card header.

Balances are fetched by range, not one request per day.

## Non-Goals

- No bank syncing.
- No Plaid integration.
- No CSV imports.
- No budget/category dashboard beyond system income and expense accounts.
- No transfers UI.
- No editing generated recurring occurrences except skip/unskip.
- No authentication changes.
