import test from 'node:test';
import assert from 'node:assert/strict';
import { withMathDelimiters as w } from '../src/lib/math-delimiters.ts';

test('a bare LaTeX working line is wrapped so it typesets', () => {
  assert.equal(w('Ar = \\frac{(20 \\times 10) + (80 \\times 11)}{100} = 10.8'), '$Ar = \\frac{(20 \\times 10) + (80 \\times 11)}{100} = 10.8$');
});

test('words around bare LaTeX stay as text and only the maths is wrapped', () => {
  assert.equal(w('Use \\frac{a}{b} to find the answer.'), 'Use $\\frac{a}{b}$ to find the answer.');
  assert.equal(w('So the area is 3 \\times 4 = 12 cm squared.'), 'So the area is $3 \\times 4 = 12$ cm squared.');
});

test('text that already has delimiters, plain text and code blocks are untouched', () => {
  for (const t of ['Ar = $\\frac{1}{2}$', 'Add the masses and divide.', 'snake_case_name is fine', '$$x^2$$', '```\n\\frac{a}{b}\n```']) assert.equal(w(t), t);
  assert.equal(w(''), '');
  assert.equal(w(null), '');
});

test('powers are wrapped', () => {
  assert.equal(w('x^2 + 3x = 4'), '$x^2 + 3x = 4$');
});
