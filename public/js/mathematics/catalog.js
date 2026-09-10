import { concepts as early_concepts } from './algebra_1_3.js';
import { concepts as middle_concepts } from './algebra_4_6.js';
import { concepts as late_concepts } from './algebra_7_9.js';
import { seeded_random } from './core.js';

const chapter_titles = [
  ['Prerequisites', '01_prerequisites'],
  ['Equations and Inequalities', '02_equations_and_inequalities'],
  ['Functions', '03_functions'],
  ['Linear Functions', '04_linear_functions'],
  ['Polynomial and Rational Functions', '05_polynomial_and_rational_functions'],
  ['Exponential and Logarithmic Functions', '06_exponential_and_logarithmic_functions'],
  ['Systems of Equations and Inequalities', '07_systems_of_equations_and_inequalities'],
  ['Analytic Geometry', '08_analytic_geometry'],
  ['Sequences, Probability, and Counting Theory', '09_sequences_probability_and_counting_theory'],
];

export const mathematics_subjects = Object.freeze([
  Object.freeze({ id: 'algebra', title: 'Algebra', description: 'Build from algebra essentials through functions, systems, and probability.' }),
]);

export const algebra_chapters = Object.freeze(chapter_titles.map(([title, filename], index) => Object.freeze({
  id: index + 1,
  title,
  pdf_url: `/resources/mathematics/algebra/${filename}.pdf`,
})));

export const algebra_concepts = Object.freeze([...early_concepts, ...middle_concepts, ...late_concepts]
  .map((concept) => Object.freeze(concept)));
const concepts_by_id = new Map(algebra_concepts.map((concept) => [concept.id, concept]));

export function generate_problem(concept_id, seed) {
  const concept = concepts_by_id.get(concept_id);
  if (!concept) throw new Error('Unknown algebra concept.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid problem seed.');
  return concept.generate(seeded_random(seed));
}
