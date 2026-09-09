// Explicit infinitives from the existing Spanish deck. English glosses use one
// sense at a time so a generated answer remains a grammatical phrase.
const verb_glosses = [
  ['ser', 'be', '{was}', 'identity or inherent quality'],
  ['estar', 'be', '{was}', 'state or location'],
  ['haber', 'have', 'had', 'auxiliary; followed by a past participle'],
  ['tener', 'have', 'had', 'possession'],
  ['ir', 'go', 'went'],
  ['hacer', 'do', 'did'],
  ['poder', 'be able to', '{was} able to', 'followed by an action'],
  ['decir', 'say', 'said'],
  ['querer', 'want', 'wanted'],
  ['ver', 'see', 'saw'],
  ['saber', 'know', 'found out', 'facts or how to do something'],
  ['creer', 'believe', 'believed'],
  ['dar', 'give', 'gave'],
  ['deber', 'owe', 'owed'],
  ['dejar', 'leave', 'left', 'leave something behind'],
  ['hablar', 'speak', 'spoke'],
  ['pasar', 'pass', 'passed'],
  ['sentir', 'feel', 'felt'],
  ['pensar', 'think', 'thought'],
  ['esperar', 'wait', 'waited'],
  ['venir', 'come', 'came'],
  ['mirar', 'look at', 'looked at'],
  ['necesitar', 'need', 'needed'],
  ['llevar', 'carry', 'carried'],
  ['encontrar', 'find', 'found'],
  ['volver', 'come back', 'came back'],
  ['llamar', 'call', 'called'],
  ['parecer', 'seem', 'seemed'],
  ['tomar', 'take', 'took'],
  ['quedar', 'remain', 'remained'],
  ['llegar', 'arrive', 'arrived'],
  ['poner', 'put', 'put'],
  ['oír', 'hear', 'heard'],
  ['salir', 'go out', 'went out'],
  ['gustar', 'be pleasing to someone', '{was} pleasing to someone'],
  ['seguir', 'follow', 'followed'],
  ['conocer', 'know', 'met', 'a person; become acquainted in the preterite'],
  ['escuchar', 'listen to', 'listened to'],
  ['matar', 'kill', 'killed'],
  ['buscar', 'look for', 'looked for'],
  ['ayudar', 'help', 'helped'],
  ['perder', 'lose', 'lost'],
  ['entender', 'understand', 'understood'],
  ['acabar', 'finish', 'finished'],
  ['tratar', 'treat', 'treated'],
  ['trabajar', 'work', 'worked'],
  ['morir', 'die', 'died'],
  ['vivir', 'live', 'lived'],
  ['valer', 'be worth', '{was} worth'],
  ['entrar', 'enter', 'entered'],
  ['empezar', 'begin', 'began'],
  ['conseguir', 'get', 'got'],
  ['pedir', 'ask for', 'asked for'],
  ['intentar', 'try', 'tried'],
  ['traer', 'bring', 'brought'],
  ['importar', 'matter', 'mattered'],
  ['preguntar', 'ask', 'asked'],
  ['terminar', 'finish', 'finished'],
  ['suponer', 'suppose', 'supposed'],
  ['recordar', 'remember', 'remembered'],
  ['cambiar', 'change', 'changed'],
  ['usar', 'use', 'used'],
  ['comer', 'eat', 'ate'],
  ['sacar', 'take out', 'took out'],
  ['mantener', 'maintain', 'maintained'],
  ['contar', 'count', 'counted'],
  ['olvidar', 'forget', 'forgot'],
  ['preocupar', 'worry someone', 'worried someone'],
  ['ganar', 'win', 'won'],
  ['abrir', 'open', 'opened'],
  ['jugar', 'play', 'played'],
  ['ocurrir', 'occur', 'occurred'],
  ['pagar', 'pay', 'paid'],
  ['permitir', 'allow', 'allowed'],
  ['recibir', 'receive', 'received'],
  ['leer', 'read', 'read', 'past read is pronounced red'],
  ['significar', 'mean', 'meant'],
  ['suceder', 'succeed someone', 'succeeded someone', 'take someone’s place'],
  ['dormir', 'sleep', 'slept'],
  ['caer', 'fall', 'fell'],
  ['enviar', 'send', 'sent'],
  ['acercar', 'bring closer', 'brought closer'],
  ['mover', 'move', 'moved'],
  ['comprar', 'buy', 'bought'],
  ['comenzar', 'start', 'started'],
  ['regresar', 'go back', 'went back'],
  ['echar', 'throw', 'threw'],
  ['convertir', 'convert', 'converted'],
  ['tocar', 'touch', 'touched'],
  ['escribir', 'write', 'wrote'],
  ['meter', 'put in', 'put in'],
  ['detener', 'stop', 'stopped', 'stop or detain someone'],
  ['decidir', 'decide', 'decided'],
  ['correr', 'run', 'ran'],
  ['funcionar', 'function', 'functioned'],
  ['presentar', 'present', 'presented'],
  ['existir', 'exist', 'existed'],
  ['mostrar', 'show', 'showed'],
  ['subir', 'go up', 'went up'],
  ['servir', 'serve', 'served'],
  ['sentar', 'seat someone', 'seated someone'],
  ['salvar', 'save', 'saved', 'rescue'],
  ['explicar', 'explain', 'explained'],
  ['levantar', 'lift', 'lifted'],
  ['considerar', 'consider', 'considered'],
  ['asegurar', 'assure', 'assured'],
  ['aceptar', 'accept', 'accepted'],
  ['quitar', 'remove', 'removed'],
  ['amar', 'love', 'loved'],
  ['coger', 'catch', 'caught', 'also vulgar in much of Latin America'],
  ['disparar', 'shoot', 'shot'],
  ['disculpar', 'excuse', 'excused'],
  ['beber', 'drink', 'drank'],
  ['vender', 'sell', 'sold'],
  ['perdonar', 'forgive', 'forgave'],
  ['aparecer', 'appear', 'appeared'],
  ['casar', 'marry a couple', 'married a couple', 'officiate; non-reflexive'],
  ['lograr', 'achieve', 'achieved'],
  ['robar', 'steal', 'stole'],
  ['prometer', 'promise', 'promised'],
  ['enseñar', 'teach', 'taught'],
  ['descubrir', 'discover', 'discovered'],
  ['andar', 'walk', 'walked'],
  ['sonar', 'sound', 'sounded'],
  ['referir', 'recount', 'recounted'],
  ['encantar', 'delight someone', 'delighted someone'],
  ['imaginar', 'imagine', 'imagined'],
  ['aprender', 'learn', 'learned'],
  ['realizar', 'carry out', 'carried out'],
  ['confiar', 'trust', 'trusted'],
  ['cerrar', 'close', 'closed'],
  ['ofrecer', 'offer', 'offered'],
  ['bajar', 'go down', 'went down'],
  ['desear', 'wish', 'wished'],
  ['callar', 'be quiet', '{was} quiet'],
  ['cuidar', 'care for', 'cared for'],
  ['preparar', 'prepare', 'prepared'],
  ['elegir', 'choose', 'chose'],
  ['desaparecer', 'disappear', 'disappeared'],
  ['mentir', 'lie', 'lied', 'tell an untruth'],
  ['romper', 'break', 'broke'],
  ['invitar', 'invite', 'invited'],
  ['obtener', 'obtain', 'obtained'],
  ['molestar', 'bother someone', 'bothered someone'],
  ['utilizar', 'use', 'used'],
  ['parar', 'stop', 'stopped'],
  ['tirar', 'throw', 'threw'],
  ['despertar', 'wake someone', 'woke someone'],
  ['resultar', 'turn out', 'turned out'],
  ['continuar', 'continue', 'continued'],
  ['responder', 'answer', 'answered'],
  ['arreglar', 'fix', 'fixed'],
  ['producir', 'produce', 'produced'],
  ['pesar', 'weigh', 'weighed'],
  ['probar', 'test', 'tested'],
  ['bastar', 'be enough', '{was} enough'],
  ['evitar', 'avoid', 'avoided'],
  ['soler', 'usually do something', 'used to do something'],
  ['reconocer', 'recognize', 'recognized'],
  ['escapar', 'escape', 'escaped'],
  ['cumplir', 'fulfill', 'fulfilled'],
  ['comprender', 'understand', 'understood'],
  ['mandar', 'send', 'sent'],
  ['partir', 'depart', 'departed'],
  ['temer', 'fear', 'feared'],
  ['alegrar', 'cheer someone up', 'cheered someone up'],
  ['llorar', 'cry', 'cried'],
  ['actuar', 'act', 'acted'],
  ['preferir', 'prefer', 'preferred'],
  ['conducir', 'drive', 'drove'],
  ['cantar', 'sing', 'sang'],
  ['proteger', 'protect', 'protected'],
  ['sufrir', 'suffer', 'suffered'],
  ['golpear', 'hit', 'hit'],
  ['abandonar', 'abandon', 'abandoned'],
  ['caminar', 'walk', 'walked'],
  ['crear', 'create', 'created'],
  ['dirigir', 'direct', 'directed'],
  ['recoger', 'pick up', 'picked up'],
  ['ocupar', 'occupy', 'occupied'],
  ['asesinar', 'murder', 'murdered'],
  ['volar', 'fly', 'flew'],
  ['reunir', 'gather', 'gathered'],
  ['crecer', 'grow', 'grew'],
  ['alcanzar', 'reach', 'reached'],
  ['devolver', 'give back', 'gave back'],
  ['joder', 'fuck', 'fucked', 'vulgar'],
  ['destruir', 'destroy', 'destroyed'],
  ['entregar', 'deliver', 'delivered'],
  ['acompañar', 'accompany', 'accompanied'],
  ['demostrar', 'demonstrate', 'demonstrated'],
  ['recuperar', 'recover', 'recovered'],
  ['merecer', 'deserve', 'deserved'],
  ['bailar', 'dance', 'danced'],
  ['incluir', 'include', 'included'],
  ['reír', 'laugh', 'laughed'],
  ['cortar', 'cut', 'cut'],
  ['formar', 'form', 'formed'],
  ['luchar', 'fight', 'fought'],
  ['estudiar', 'study', 'studied'],
  ['resolver', 'solve', 'solved'],
  ['guardar', 'store', 'stored'],
  ['controlar', 'control', 'controlled'],
  ['observar', 'observe', 'observed'],
  ['atacar', 'attack', 'attacked'],
  ['señalar', 'point out', 'pointed out'],
  ['negar', 'deny', 'denied'],
  ['marchar', 'march', 'marched'],
  ['nacer', 'be born', '{was} born'],
  ['averiguar', 'find out', 'found out', 'investigate'],
  ['esconder', 'hide', 'hid'],
  ['costar', 'cost', 'cost'],
  ['soltar', 'release', 'released'],
  ['gritar', 'shout', 'shouted'],
  ['contestar', 'reply', 'replied'],
  ['jurar', 'swear', 'swore'],
  ['agradecer', 'thank', 'thanked'],
  ['unir', 'unite', 'united'],
  ['disfrutar', 'enjoy', 'enjoyed'],
  ['apostar', 'bet', 'bet'],
  ['odiar', 'hate', 'hated'],
  ['pelear', 'fight', 'fought'],
  ['acordar', 'agree', 'agreed', 'reach an agreement'],
  ['enfrentar', 'face', 'faced'],
  ['representar', 'represent', 'represented'],
  ['construir', 'build', 'built'],
  ['mencionar', 'mention', 'mentioned'],
  ['revisar', 'review', 'reviewed'],
  ['atrapar', 'catch', 'caught', 'trap'],
  ['manejar', 'handle', 'handled'],
  ['interesar', 'interest someone', 'interested someone'],
  ['despedir', 'dismiss', 'dismissed'],
  ['alejar', 'move something away', 'moved something away'],
  ['cometer', 'commit', 'committed'],
  ['huir', 'flee', 'fled'],
  ['informar', 'inform', 'informed'],
  ['hallar', 'find', 'found'],
  ['enterar', 'inform', 'informed', 'non-reflexive; make someone aware'],
  ['depender', 'depend', 'depended'],
  ['compartir', 'share', 'shared'],
  ['besar', 'kiss', 'kissed'],
  ['pertenecer', 'belong', 'belonged'],
  ['repetir', 'repeat', 'repeated'],
  ['engañar', 'deceive', 'deceived'],
  ['cubrir', 'cover', 'covered'],
  ['permanecer', 'remain', 'remained'],
  ['viajar', 'travel', 'traveled'],
  ['apartar', 'move something aside', 'moved something aside'],
  ['asustar', 'frighten', 'frightened'],
  ['desarrollar', 'develop', 'developed'],
  ['calmar', 'calm', 'calmed'],
  ['prestar', 'lend', 'lent'],
  ['discutir', 'discuss', 'discussed'],
  ['pegar', 'stick', 'stuck'],
  ['admitir', 'admit', 'admitted'],
  ['defender', 'defend', 'defended'],
  ['superar', 'overcome', 'overcame'],
  ['apoyar', 'support', 'supported'],
  ['doler', 'hurt', 'hurt', 'ache or cause pain'],
  ['oler', 'smell', 'smelled'],
  ['bromear', 'joke around', 'joked around'],
  ['limpiar', 'clean', 'cleaned'],
  ['encargar', 'entrust', 'entrusted'],
  ['declarar', 'declare', 'declared'],
  ['colocar', 'place', 'placed'],
  ['visitar', 'visit', 'visited'],
  ['indicar', 'indicate', 'indicated'],
  ['causar', 'cause', 'caused'],
  ['afirmar', 'affirm', 'affirmed'],
  ['celebrar', 'celebrate', 'celebrated'],
  ['divertir', 'amuse someone', 'amused someone'],
  ['comprobar', 'verify', 'verified'],
  ['cenar', 'have dinner', 'had dinner'],
  ['iniciar', 'initiate', 'initiated'],
  ['descansar', 'rest', 'rested'],
  ['retirar', 'withdraw', 'withdrew'],
  ['arruinar', 'ruin', 'ruined'],
];

export const SPANISH_CONJUGATION_PERSONS = Object.freeze(['yo', 'tu', 'usted', 'nosotros', 'ustedes']);
export const SPANISH_CONJUGATION_TENSES = Object.freeze([
  'present', 'preterite', 'imperfect', 'future',
  'imperative_affirmative', 'imperative_negative',
]);

export const SPANISH_VERBS = Object.freeze(Object.fromEntries(verb_glosses.map(
  ([infinitive, english_base, english_past, meaning = '']) => [infinitive, Object.freeze({
    infinitive,
    english_base,
    english_past,
    meaning,
    // RAE: soler is defective; haber has no imperative in modern usage.
    allowed_tenses: infinitive === 'soler' ? Object.freeze(['present', 'imperfect'])
      : infinitive === 'haber' ? Object.freeze(['present', 'preterite', 'imperfect', 'future'])
        : SPANISH_CONJUGATION_TENSES,
  })],
)));

const subject_labels = {
  yo: { spanish: 'yo', english: 'I', cue: '' },
  tu: { spanish: 'tú', english: 'you', cue: 'informal singular' },
  usted: { spanish: 'usted', english: 'you', cue: 'formal singular' },
  nosotros: { spanish: 'nosotros', english: 'we', cue: '' },
  ustedes: { spanish: 'ustedes', english: 'you', cue: 'plural' },
};

const tense_labels = {
  present: { spanish: 'Presente', english: 'Present' },
  preterite: { spanish: 'Pretérito indefinido', english: 'Preterite · completed past' },
  imperfect: { spanish: 'Pretérito imperfecto', english: 'Imperfect · habitual or ongoing past' },
  future: { spanish: 'Futuro simple', english: 'Simple future' },
  imperative_affirmative: { spanish: 'Imperativo afirmativo', english: 'Affirmative imperative' },
  imperative_negative: { spanish: 'Imperativo negativo', english: 'Negative imperative' },
};

// Regular model endings only. All irregular stems, spellings and accents are
// supplied by the caller from conjugation overrides, never stored as word cards.
const regular_endings = {
  present: { ar: ['o', 'as', 'a', 'amos', 'an'], er: ['o', 'es', 'e', 'emos', 'en'], ir: ['o', 'es', 'e', 'imos', 'en'] },
  preterite: { ar: ['é', 'aste', 'ó', 'amos', 'aron'], er: ['í', 'iste', 'ió', 'imos', 'ieron'], ir: ['í', 'iste', 'ió', 'imos', 'ieron'] },
  imperfect: { ar: ['aba', 'abas', 'aba', 'ábamos', 'aban'], er: ['ía', 'ías', 'ía', 'íamos', 'ían'], ir: ['ía', 'ías', 'ía', 'íamos', 'ían'] },
  imperative_affirmative: { ar: [null, 'a', 'e', 'emos', 'en'], er: [null, 'e', 'a', 'amos', 'an'], ir: [null, 'e', 'a', 'amos', 'an'] },
  imperative_negative: { ar: [null, 'es', 'e', 'emos', 'en'], er: [null, 'as', 'a', 'amos', 'an'], ir: [null, 'as', 'a', 'amos', 'an'] },
};
const future_endings = ['é', 'ás', 'á', 'emos', 'án'];
const english_imperfect = {
  haber: 'had',
  nacer: '{was} being born',
  soler: 'used to do something',
};

export function get_spanish_verb(front) {
  if (typeof front !== 'string') return null;
  const infinitive = front.trim().normalize('NFC').toLowerCase();
  return Object.hasOwn(SPANISH_VERBS, infinitive) ? SPANISH_VERBS[infinitive] : null;
}

/** Return a bare form, or null for an unsupported verb, tense or person.
 * Overrides are { [tense]: { [person]: form } }; negative commands also supply
 * the bare form (e.g. 'tengas'), with 'no' added only when rendering the card.
 */
export function conjugate_spanish_verb(infinitive, tense, person, overrides = {}) {
  const verb = get_spanish_verb(infinitive);
  const person_index = SPANISH_CONJUGATION_PERSONS.indexOf(person);
  if (!verb || person_index < 0 || !verb.allowed_tenses.includes(tense)
    || (tense.startsWith('imperative_') && person === 'yo')) return null;
  const override = overrides?.[tense]?.[person];
  if (typeof override === 'string' && override.trim()) return override.trim();
  const infinitive_text = verb.infinitive;
  if (tense === 'future') return infinitive_text + future_endings[person_index];
  const verb_class = infinitive_text.slice(-2).replace('í', 'i');
  return infinitive_text.slice(0, -2) + regular_endings[tense][verb_class][person_index];
}

function english_conjugation(verb, tense, person) {
  const { english, cue } = subject_labels[person];
  const base = verb.english_base;
  let phrase;
  if (tense.startsWith('imperative_')) {
    const negative = tense === 'imperative_negative';
    phrase = person === 'nosotros'
      ? `let’s ${negative ? 'not ' : ''}${base}`
      : `${negative ? 'do not ' : ''}${base}`;
  } else {
    let action;
    if (tense === 'present') {
      action = base.replace(/^be\b/, person === 'yo' ? 'am' : 'are');
    } else if (tense === 'preterite') {
      action = verb.english_past.replace('{was}', person === 'yo' ? 'was' : 'were');
    } else if (tense === 'imperfect') {
      action = (english_imperfect[verb.infinitive] || `used to ${base}`)
        .replace('{was}', person === 'yo' ? 'was' : 'were');
    } else {
      action = `will ${base}`;
    }
    phrase = `${english} ${action}`;
  }
  phrase = phrase[0].toUpperCase() + phrase.slice(1);
  if (cue) phrase += ` (${cue})`;
  return [phrase, tense_labels[tense].english, verb.meaning].filter(Boolean).join('\n');
}

/** Generate virtual content only. IDs and progress belong to the repository. */
export function generate_spanish_conjugations(infinitive, overrides = {}) {
  const verb = get_spanish_verb(infinitive);
  if (!verb) return [];
  const cards = [];
  for (const tense of verb.allowed_tenses) {
    for (const person of SPANISH_CONJUGATION_PERSONS) {
      const form = conjugate_spanish_verb(verb.infinitive, tense, person, overrides);
      if (!form) continue;
      const negative = tense === 'imperative_negative' ? 'no ' : '';
      cards.push({
        tense,
        person,
        front: `${subject_labels[person].spanish} ${negative}${form}\n${tense_labels[tense].spanish}\nInfinitivo: ${verb.infinitive}`,
        back: `${english_conjugation(verb, tense, person)}\nInfinitive: ${verb.infinitive}`,
      });
    }
  }
  return cards;
}
