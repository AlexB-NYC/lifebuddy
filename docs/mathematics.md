# Mathematics practice

Open **Knowledge → Mathematics → Algebra**. Algebra follows the nine chapters and 59 sections of the supplied [OpenStax College Algebra 2e outline](https://openstax.org/books/college-algebra-2e/pages/preface), with 181 independently tracked concepts. The chapter PDFs already in `public/resources/mathematics/algebra/` remain the reference material; the book button opens the associated chapter in a new tab and does not submit a result.

| Chapter | Concepts |
| --- | ---: |
| 1. Prerequisites | 25 |
| 2. Equations and Inequalities | 25 |
| 3. Functions | 25 |
| 4. Linear Functions | 10 |
| 5. Polynomial and Rational Functions | 22 |
| 6. Exponential and Logarithmic Functions | 22 |
| 7. Systems of Equations and Inequalities | 18 |
| 8. Analytic Geometry | 12 |
| 9. Sequences, Probability, and Counting Theory | 22 |

## Progress and practice

Categories are **Learning → Familiar → Learned → Memorized → Review → Known**. A concept advances after three consecutive correct results and drops after three consecutive incorrect results. A correct result clears its incorrect streak and vice versa. A completed three-result streak resets; progress stays within Learning and Known. Streaks persist separately for each concept, across intervening concepts and sessions.

Problems are interleaved from shuffled concept pools. The normal stream includes the newest unlocked chapter and earlier concepts below Known, with three current-chapter selections for each earlier review when both pools are available. A concept is visited before its pool is reshuffled, and immediate repeats are avoided when another eligible concept is available. There are no timed snoozes.

Chapter 1 is unlocked initially. Chapter N unlocks when every concept in chapter N−1 reaches Memorized or higher. Unlocks are permanent: a later demotion adds earlier practice without removing access to later chapters. Known concepts leave the normal practice stream.

**Check answer** submits one result. Empty, malformed, or unsupported input does not change progress. **How to solve** reveals a worked solution and counts as one incorrect result if the problem has not already been graded. Viewing the solution after grading does not create another result. **Next problem** is explicit so feedback stays available while reading. Scratch work is separate from the graded fields.

## Generation and grading

The catalog, problem families, expected answers, and worked steps live in `public/js/mathematics/`. Problems are generated on demand from a concept ID and random unsigned 32-bit seed. The API regenerates and checks the same problem rather than accepting a client-supplied correct/incorrect flag. Generated questions, answers, and scratch work are not stored in D1.

MathLive supplies LaTeX display, editable mathematical notation, and the mobile math keyboard. It loads only when Algebra is opened; a failed load offers a retry. Number, expression, solution-set, interval, choice, coordinate, and matrix tasks use appropriate fields. The grading parser is bounded and never evaluates JavaScript. It handles numeric equivalence, rational-polynomial identities, requested expanded/factored forms, unordered solution sets, and interval endpoints/unions. Tasks requiring transcendental models ask for the relevant numeric parameters or values with stated tolerances instead of pretending to prove arbitrary symbolic identities.

The three new D1 tables store sparse concept progress, permanent chapter unlocks, and result receipts. Receipts retain attempt identity, concept, seed, and result to make retries idempotent, without storing generated problem content. All reads and writes use the authenticated user. A receipt, streak update, and chapter unlocking are applied in one D1 batch.

## Deployment

After merging and pulling the branch, apply migration `0041_mathematics_progress.sql`:

```sh
npm run d1:migrate:remote
```

A Pages deployment does not apply D1 migrations. The additive migration preserves language-card and other existing data. `docs/database_schema.sql` includes the same table definitions.

## Manual smoke check

1. Open Mathematics, then Algebra. Verify typeset questions, editable math, mobile keyboard, and chapter 1 as the initial available chapter.
2. Answer problems from several concepts; verify the concepts are interleaved and each streak resumes independently. Check three correct results promote a concept and three incorrect results demote it.
3. Open the book button. Verify the correct chapter opens in another tab and the streak is unchanged.
4. Select **How to solve** on an ungraded problem. Verify one incorrect result and the generated step-by-step explanation. Reopen the explanation and verify no second result.
5. Enter an empty or malformed answer. Verify helpful feedback with no progress change. Try equivalent fractions/decimals, reordered roots, and required factoring form.
6. Interrupt a result request, then retry. Verify the same attempt is submitted and counted once. Navigate away and back while a request is pending.
7. Reach Memorized for all concepts in a chapter. Verify the next chapter unlocks, earlier concepts remain in practice until Known, and a later demotion does not relock the chapter.
8. Check graph pointer/keyboard controls, synchronized coordinate fields, matrix layouts, narrow screens, and keyboard focus after feedback. Verify language normal/inverse cards still work.

Focused automated checks:

```sh
node --test tests/mathematics*.test.mjs tests/knowledge*.test.mjs tests/spanish_conjugation*.test.mjs
```
