# Knowledge flash-card decks

LifeBuddy stores language prompts on the front and concise English glosses on the back. The primary `default` user has 1,000-card Spanish, Japanese, and Thai decks. Japanese and Thai fronts use two lines: natural script followed by romanization.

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
