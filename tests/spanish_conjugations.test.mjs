import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SPANISH_CONJUGATION_PERSONS,
  conjugate_spanish_verb,
  generate_spanish_conjugations,
  get_spanish_verb,
} from '../functions/_lib/spanish_conjugations.mjs';

function forms(infinitive, tense, overrides) {
  return SPANISH_CONJUGATION_PERSONS.map(
    (person) => conjugate_spanish_verb(infinitive, tense, person, overrides),
  );
}

function card(infinitive, tense, person, overrides) {
  return generate_spanish_conjugations(infinitive, overrides).find(
    (item) => item.tense === tense && item.person === person,
  );
}

test('only explicitly supported infinitives unlock conjugations', () => {
  assert.equal(get_spanish_verb('  HABLAR ').infinitive, 'hablar');
  assert.equal(get_spanish_verb('oi\u0301r').infinitive, 'oír');
  for (const front of ['lugar', 'mar', 'placer', 'familiar', 'al', 'tengo', 'hablarse', null]) {
    assert.equal(get_spanish_verb(front), null);
    assert.deepEqual(generate_spanish_conjugations(front), []);
  }
});

test('regular ar, er, and ir indicative forms include the requested five subjects', () => {
  assert.deepEqual(forms('hablar', 'present'), ['hablo', 'hablas', 'habla', 'hablamos', 'hablan']);
  assert.deepEqual(forms('comer', 'present'), ['como', 'comes', 'come', 'comemos', 'comen']);
  assert.deepEqual(forms('vivir', 'present'), ['vivo', 'vives', 'vive', 'vivimos', 'viven']);
  assert.deepEqual(forms('hablar', 'preterite'), ['hablé', 'hablaste', 'habló', 'hablamos', 'hablaron']);
  assert.deepEqual(forms('comer', 'preterite'), ['comí', 'comiste', 'comió', 'comimos', 'comieron']);
  assert.deepEqual(forms('vivir', 'preterite'), ['viví', 'viviste', 'vivió', 'vivimos', 'vivieron']);
  assert.deepEqual(forms('hablar', 'imperfect'), ['hablaba', 'hablabas', 'hablaba', 'hablábamos', 'hablaban']);
  assert.deepEqual(forms('comer', 'imperfect'), ['comía', 'comías', 'comía', 'comíamos', 'comían']);
  assert.deepEqual(forms('vivir', 'future'), ['viviré', 'vivirás', 'vivirá', 'viviremos', 'vivirán']);
});

test('affirmative and negative imperatives have different tú forms and no yo', () => {
  assert.deepEqual(forms('hablar', 'imperative_affirmative'), [null, 'habla', 'hable', 'hablemos', 'hablen']);
  assert.deepEqual(forms('hablar', 'imperative_negative'), [null, 'hables', 'hable', 'hablemos', 'hablen']);
  assert.deepEqual(forms('comer', 'imperative_affirmative'), [null, 'come', 'coma', 'comamos', 'coman']);
  assert.deepEqual(forms('vivir', 'imperative_negative'), [null, 'vivas', 'viva', 'vivamos', 'vivan']);
  assert.equal(conjugate_spanish_verb('hablar', 'present', 'vosotros'), null);
  assert.equal(conjugate_spanish_verb('hablar', 'subjunctive', 'yo'), null);
  const cards = generate_spanish_conjugations('hablar');
  assert.equal(cards.length, 28);
  assert.equal(new Set(cards.map(({ tense, person }) => `${tense}:${person}`)).size, 28);
});

test('supplied irregular forms replace only their matching tense and person', () => {
  const overrides = {
    present: { yo: 'tengo', tu: 'tienes' },
    future: { yo: 'tendré' },
    imperative_affirmative: { tu: 'ten' },
    imperative_negative: { tu: 'tengas' },
  };
  assert.equal(conjugate_spanish_verb('tener', 'present', 'yo', overrides), 'tengo');
  assert.equal(conjugate_spanish_verb('tener', 'present', 'nosotros', overrides), 'tenemos');
  assert.equal(conjugate_spanish_verb('tener', 'future', 'yo', overrides), 'tendré');
  assert.equal(card('tener', 'imperative_affirmative', 'tu', overrides).front, 'ten');
  assert.equal(card('tener', 'imperative_negative', 'tu', overrides).front, 'no tengas');
  assert.equal(conjugate_spanish_verb('tener', 'imperative_negative', 'yo', { imperative_negative: { yo: 'tenga' } }), null);
});

test('only the English side retains tense and subject distinctions', () => {
  const preterite = card('hablar', 'preterite', 'nosotros');
  const imperfect = card('hablar', 'imperfect', 'nosotros');
  assert.equal(preterite.front, 'hablamos');
  assert.equal(imperfect.front, 'hablábamos');
  assert.equal(preterite.back, 'We spoke\nPreterite · completed past');
  assert.equal(imperfect.back, 'We used to speak\nImperfect · habitual or ongoing past');
  assert.equal(card('hablar', 'present', 'tu').back, 'You speak (informal singular)\nPresent');
  assert.equal(card('hablar', 'present', 'usted').back, 'You speak (formal singular)\nPresent');
  assert.equal(card('hablar', 'present', 'ustedes').back, 'You speak (plural)\nPresent');
  assert.equal(card('hablar', 'future', 'yo').back, 'I will speak\nSimple future');
  assert.equal(card('hablar', 'imperative_affirmative', 'nosotros').back, 'Let’s speak\nAffirmative imperative');
  assert.equal(card('hablar', 'imperative_negative', 'nosotros').back, 'Let’s not speak\nNegative imperative');
  assert.equal(card('hablar', 'imperative_negative', 'usted').back, 'Do not speak (formal singular)\nNegative imperative');
});

test('learner English preserves grammatical subjects and lexical meaning', () => {
  assert.match(card('gustar', 'present', 'yo').back, /^I am pleasing to someone\n/);
  assert.match(card('encantar', 'present', 'tu').back, /^You delight someone/);
  assert.match(card('nacer', 'preterite', 'yo').back, /^I was born\n/);
  assert.match(card('nacer', 'preterite', 'ustedes').back, /^You were born \(plural\)/);
  assert.match(card('nacer', 'imperfect', 'yo').back, /^I was being born\n/);
  assert.match(card('ser', 'present', 'yo').back, /\nidentity or inherent quality$/);
  assert.match(card('estar', 'present', 'yo').back, /\nstate or location$/);
  assert.match(card('saber', 'preterite', 'yo').back, /^I found out\n/);
  assert.match(card('conocer', 'preterite', 'yo').back, /^I met\n/);
  assert.match(card('sentar', 'present', 'yo').back, /^I seat someone\n/);
});

test('defective and auxiliary verbs avoid nonexistent or archaic study prompts', () => {
  const soler_cards = generate_spanish_conjugations('soler');
  assert.equal(soler_cards.length, 10);
  assert.deepEqual([...new Set(soler_cards.map(({ tense }) => tense))], ['present', 'imperfect']);
  assert.equal(conjugate_spanish_verb('soler', 'future', 'yo'), null);
  assert.match(card('soler', 'imperfect', 'yo').back, /^I used to do something\nImperfect/);
  assert.equal(generate_spanish_conjugations('haber').length, 20);
  assert.equal(conjugate_spanish_verb('haber', 'imperative_affirmative', 'tu'), null);
  assert.match(card('haber', 'imperfect', 'yo').back, /^I had\nImperfect.*\nauxiliary; followed by a past participle$/);
});

test('conjugation cards omit parent infinitives and optional Spanish subject pronouns', () => {
  const bromeamos = card('bromear', 'present', 'nosotros');
  assert.equal(bromeamos.front, 'bromeamos');
  assert.equal(bromeamos.back, 'We joke around\nPresent');
  const shared_override = { preterite: { yo: 'fui' } };
  const ser = card('ser', 'preterite', 'yo', shared_override);
  const ir = card('ir', 'preterite', 'yo', shared_override);
  assert.equal(ser.front, 'fui');
  assert.equal(ir.front, 'fui');
  const acabar = card('acabar', 'present', 'yo');
  const terminar = card('terminar', 'present', 'yo');
  assert.equal(acabar.back, 'I finish\nPresent');
  assert.equal(terminar.back, 'I finish\nPresent');
  for (const infinitive of ['hablar', 'comer', 'vivir']) {
    for (const conjugation of generate_spanish_conjugations(infinitive)) {
      assert.doesNotMatch(conjugation.front, /^(yo|tú|usted|nosotros|ustedes)\b|\n/);
      assert.doesNotMatch(`${conjugation.front}\n${conjugation.back}`, /Infinitiv[eo]:/);
    }
  }
});
