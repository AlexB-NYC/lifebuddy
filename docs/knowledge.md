# Knowledge flash-card decks

LifeBuddy stores flash cards with the Spanish prompt on the front and a concise English gloss on the back. The initial Spanish deck contains exactly 1,000 high-frequency entries for the primary `default` user.

## Spanish source and curation

The ranking is derived from `frequency.csv` in [`doozan/spanish_data`](https://github.com/doozan/spanish_data) at commit [`36fbec0febe5c6cd4b42bd1a5d7ca16126ce90f1`](https://github.com/doozan/spanish_data/tree/36fbec0febe5c6cd4b42bd1a5d7ca16126ce90f1). That project aggregates the counts of inflected forms into dictionary lemmas. Its source attribution identifies the frequency data as derived from the FrequencyWords Spanish corpus under a Creative Commons Attribution-ShareAlike license. The short English glosses in LifeBuddy were edited specifically for this deck rather than copied from another flash-card deck.

“Most common” depends on the source corpus, so the deck should be understood as a curated high-frequency list, not a universal ranking. Selection applies these rules:

- Keep one NFC-normalized Spanish front per lemma, in descending source frequency.
- Keep verbs only as infinitives; do not add conjugated-form cards or conjugation tables.
- Remove proper names, abbreviations, foreign-language noise, isolated letters, and duplicate lemmas, then continue down the ranking until the deck contains 1,000 entries.
- Preserve meaningful accent distinctions and useful function words.
- Replace a small number of phrase fragments with common short expressions, such as `por favor`, `sin embargo`, and `a través de`.
- Keep English backs short, combining only closely related everyday senses.

The phrase treatment follows the same conservative idea used by [`doozan/6001_Spanish`](https://github.com/doozan/6001_Spanish/tree/a7464303685fab247759211a6fc9d060d3cab616), which is published under CC BY 4.0.

## Database scope and deployment

Migration `0034_spanish_flash_cards.sql` is data-only. It inserts the deck for `user_id = 'default'`, because Knowledge flash-card progress is stored on each user's card row and the primary LifeBuddy account uses that ID. It does not create shared rows whose snooze state could leak between accounts.

The migration preserves an existing Spanish card with the same front, including its current snooze state, and can be replayed without duplicating seeded fronts. Future built-in decks for multiple accounts should use a separate content catalog plus per-user progress instead of copying these user-owned rows.

After merging, apply the D1 migration explicitly:

```sh
npm run d1:migrate:remote
```

A Pages deployment by itself does not populate D1. Verify the primary deck after migration:

```sql
SELECT COUNT(*)
FROM knowledge_flash_cards
WHERE user_id = 'default' AND subject = 'spanish';
```

The expected count is `1000`.
