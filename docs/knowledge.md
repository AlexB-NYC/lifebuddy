# Knowledge flash-card decks

LifeBuddy stores language prompts on the front and concise English glosses on the back. The primary `default` user has 1,000-card Spanish, Japanese, and Thai decks. Japanese and Thai fronts use two lines: natural script followed by romanization.

Enable **Inverse mode** beside **Randomize cards** to practice from English to the selected language: the stored back appears first, and revealing the answer shows the stored front, including script and romanization. Normal and inverse practice have separate learning categories, snooze schedules, and progressive snooze stages. Existing normal progress is preserved; every card starts in Learning for inverse practice, including cards already snoozed forever in normal mode.

Switching modes reloads the ready cards (or selected review category) and category counts for that direction, hides the answer, and closes the snooze menu. Each direction can have a different available deck. Category review remains read-only. The setting stays selected across language and category navigation until the page is reloaded, when normal mode is restored.

Apply migration `0039_flash_card_inverse_progress.sql` with `npm run d1:migrate:remote` before using inverse progress. It adds independent inverse fields without copying or resetting normal progress. The flash-card list API accepts `direction=normal|inverse`; snooze requests accept the same `direction` in their JSON body. Omitting direction uses normal progress.

## Spanish verb conjugations

The 277 supported infinitives in the existing Spanish deck unlock conjugation practice when that infinitive reaches **Memorized**, **Review**, or **Known**. Unlocking is permanent and separate for normal and inverse practice: a memorized normal infinitive unlocks normal conjugations; its inverse must reach the threshold to unlock inverse conjugations. Existing qualifying verbs are unlocked by the migration. Nouns, unsupported words, Japanese, and Thai are not expanded.

Each form has its own Learning → Known progression and snooze schedule in each direction. A parent snooze, another conjugation, and the opposite direction do not change that form's progress. Unlocking refreshes the deck and counts immediately. Category review includes the unlocked forms and remains read-only.

Supported forms:

| Tense or mood | Subjects |
| --- | --- |
| Present | yo, tú, usted, nosotros, ustedes |
| Preterite (completed past) | yo, tú, usted, nosotros, ustedes |
| Imperfect (habitual or ongoing past) | yo, tú, usted, nosotros, ustedes |
| Simple future | yo, tú, usted, nosotros, ustedes |
| Affirmative imperative | tú, usted, nosotros, ustedes |
| Negative imperative | tú, usted, nosotros, ustedes |

This is up to 28 cards per verb in each direction. `soler` has present and imperfect cards only; `haber` has the four indicative tenses and no commands. There are no yo imperatives or vosotros cards. The Spanish side shows only the conjugated form, without optional subject pronouns, tense labels, or the parent infinitive. Negative commands retain `no`. The English side keeps the subject, tense, and meaning cues, including informal singular, formal singular, and plural “you”, but omits the parent infinitive. These rules follow the language in inverse mode too. Identical forms such as `fui` can share visible text while retaining separate cards and progress.

The cards are generated when the deck is requested. Regular text is never inserted into `knowledge_flash_cards` or progress rows. Shared spelling/irregular exceptions are stored in `knowledge_spanish_conjugation_overrides`, keyed by infinitive, tense, and person. `knowledge_flash_card_conjugation_progress` stores only an individual form's progress and creates a row on its first snooze. Cards have stable IDs such as `conjugation:42:present:yo` and use the existing snooze endpoint. Parent unlock flags prevent a shorter later snooze from hiding already-unlocked forms.

Apply `0040_spanish_conjugations.sql` with `npm run d1:migrate:remote` after pulling this change and before using the updated flash-card API. The migration preserves all existing vocabulary and both directions' study progress. Source details and the exception-data license are in [Spanish conjugation sources](spanish_conjugation_sources.md).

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
