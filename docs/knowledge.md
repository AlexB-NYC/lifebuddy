# Knowledge flash-card decks

LifeBuddy stores language prompts on the front and concise English glosses on the back. The primary `default` user has 1,000-card Spanish, Japanese, and Thai decks. Japanese and Thai fronts use two lines: natural script followed by romanization.

Enable **Inverse mode** beside **Randomize cards** to practice from English to the selected language: the stored back appears first, and revealing the answer shows the stored front, including script and romanization. Normal and inverse practice have separate learning categories, snooze schedules, and progressive snooze stages. Existing normal progress is preserved; every card starts in Learning for inverse practice, including cards already snoozed forever in normal mode.

Switching modes reloads the ready cards (or selected review category) and category counts for that direction, hides the answer, and closes the snooze menu. Each direction can have a different available deck. Category review remains read-only. The setting stays selected across language and category navigation until the page is reloaded, when normal mode is restored.

Apply migration `0039_flash_card_inverse_progress.sql` with `npm run d1:migrate:remote` before using inverse progress. It adds independent inverse fields without copying or resetting normal progress. The flash-card list API accepts `direction=normal|inverse`; snooze requests accept the same `direction` in their JSON body. Omitting direction uses normal progress.

## Japanese and Thai sources

The Japanese ranking is derived from the University of Leeds Japanese Internet Corpus cleanup in [`hingston/japanese`](https://github.com/hingston/japanese/tree/8590ae556bfdb69fdb967941cc4bf43f7f4c2902) under CC BY 2.5. Readings and short English glosses are derived from JMdict/EDRDG, with explicit learner-facing handling for ambiguous high-frequency grammar words.

The Thai ranking uses Thai National Corpus frequency data distributed with [PyThaiNLP](https://github.com/PyThaiNLP/pythainlp). Romanization is generated with PyThaiNLP's Thai2Rom model. English glosses are adapted and shortened from NECTEC LEXiTRON.

This product is created by the adaptation of LEXiTRON developed by NECTEC (<http://www.nectec.or.th/>).

“Most common” depends on the source corpus, so each deck should be understood as a curated high-frequency list rather than a universal ranking.

## Database scope and migration history

Migration `0038_japanese_thai_flash_cards.sql` inserts both decks for `user_id = 'default'`. It preserves an existing matching card and its snooze state, and it can be replayed without duplicating seeded fronts.

The migration directory was intentionally reset when `0038` was added. Historical migrations through `0037` had already been applied to the production D1 database and did not form a complete clean-database bootstrap set. The current schema snapshot remains in `docs/database_schema.sql`.

After merging, apply the D1 migration explicitly:

```sh
npm run d1:migrate:remote
```

A Pages deployment by itself does not populate D1. Verify the primary decks after migration:

```sql
SELECT
  subject,
  COUNT(*) AS cards,
  SUM(CASE WHEN instr(front, char(10)) > 0 THEN 1 ELSE 0 END) AS two_line_fronts
FROM knowledge_flash_cards
WHERE user_id = 'default'
  AND subject IN ('japanese', 'thai')
GROUP BY subject
ORDER BY subject;
```

Both subjects should report `1000` cards and `1000` two-line fronts.
