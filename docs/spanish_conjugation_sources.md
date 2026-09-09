# Spanish conjugation sources

The conjugation inventory follows the 277 infinitive verbs in LifeBuddy's original 1,000-word Spanish seed. Only supported infinitives are expanded. No conjugation is inserted as a vocabulary word.

## Offline source and derivation

The exception seed was derived from [Seven Stems Conjugator](https://github.com/johnwarden/seven-stems-conjugator/tree/b547d7a05753d3f59474de9134a14b6c26f71905), commit `b547d7a05753d3f59474de9134a14b6c26f71905`, using its `conjugate(...).display_form` output. The project's [MIT license](https://github.com/johnwarden/seven-stems-conjugator/blob/b547d7a05753d3f59474de9134a14b6c26f71905/LICENSE) expressly covers its bundled verb data. Its code and full conjugated output are not runtime dependencies.

For each supported verb, compare its source form with LifeBuddy's plain regular `-ar`, `-er`, or `-ir` endings. Persist only differing `(infinitive, tense, person, form)` values. This includes irregular stems, accent changes, and spelling changes such as `busqué`, `llegue`, and `averigüemos`; a complete morphology engine is unnecessary at runtime. Negative-imperative overrides contain the inflected verb without `no`, which the card formatter adds.

The resulting 7,730 supported forms comprise 6,344 regular forms generated at runtime and 1,386 stored exceptions across 118 infinitives. Every exception is keyed to its infinitive, tense, and person. Per-user review progress is separate from this shared linguistic data.

## Editorial checks against RAE/ASALE

The source was reviewed for the existing deck and the following differences were applied before generating the seed:

| Form | Handling | Primary reference |
| --- | --- | --- |
| `mantén`, `detén`, `obtén` | Restore the written accent missing from the source's affirmative tú commands for these compounds of `tener`. | [mantener](https://www.rae.es/dpd/mantener), [detener](https://www.rae.es/dpd/detener), [obtener](https://www.rae.es/dpd/obtener) |
| `rio` | Use the modern spelling without a written accent for third-person singular preterite of `reír`. | [RAE/ASALE: tilde](https://www.rae.es/dpd/tilde) |
| `hui` | Use the modern spelling without a written accent for first-person singular preterite of `huir`. | [RAE/ASALE: huir](https://www.rae.es/dpd/huir) |
| `vamos` | Select the usual affirmative nosotros command of `ir`; `vayamos` is also valid in exhortations. Negative uses `no vayamos`. | [RAE/ASALE: ir, §2](https://www.rae.es/dpd/ir) |
| `soler` | Generate present and imperfect only. Do not invent future or imperative cards for this defective verb. | [RAE/ASALE: soler](https://www.rae.es/dpd/soler) |
| `haber` | Generate the four indicative tenses only; its imperative is not used in contemporary Spanish. Its grammatical-person forms represent auxiliary `haber`, not impersonal existential `hay`. | [RAE/ASALE: haber](https://www.rae.es/dpd/haber) |

Commands use tú, usted, nosotros, and ustedes. There is no yo imperative. No vosotros or vos forms are included. The two past categories are preterite (completed past) and imperfect (ongoing or habitual past). English card text identifies the grammatical person and tense. Spanish card text omits optional subject pronouns and grammar labels, and neither side includes a parent-infinitive label. These presentation rules also apply in inverse mode.

## Third-party notice

The following notice applies to the Seven Stems data used to derive the exception seed:

```text
MIT License

Copyright (c) 2026 Jonathan R. Warden

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
