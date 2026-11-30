import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWorkedSteps } from '../src/lib/worked-steps.ts';

const LIVE = '**Step 1: Multiply isotope masses by their abundances**\nCalculate the contribution of each isotope to the average mass.\n$$20 \\times 10 = 200$$\n$$80 \\times 11 = 880$$\n\n**Step 2: Add the contributions**\nSum the weighted masses of the isotopes.\n$$200 + 880 = 1080$$\n\n**Step 3: Divide by total percentage**\nDivide the total by 100 to find the relative atomic mass.\n$$\\frac{1080}{100} = 10.8$$';

test('a step-format solution is split into numbered steps with titles, descriptions and formulas', () => {
  const steps = parseWorkedSteps(LIVE);
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map(s => s.n), [1, 2, 3]);
  assert.equal(steps[0].title, 'Multiply isotope masses by their abundances');
  assert.equal(steps[0].description, 'Calculate the contribution of each isotope to the average mass.');
  assert.deepEqual(steps[0].formulas, ['$$20 \\times 10 = 200$$', '$$80 \\times 11 = 880$$']);   // several formulas in one step are kept
  assert.deepEqual(steps[2].formulas, ['$$\\frac{1080}{100} = 10.8$$']);
});

test('a single step without a formula or description is fine', () => {
  const [s] = parseWorkedSteps('**Step 1: Calculate**\nNeutrons = 25 - 12 = 13');
  assert.equal(s.title, 'Calculate'); assert.equal(s.description, 'Neutrons = 25 - 12 = 13'); assert.deepEqual(s.formulas, []);
});

test('anything that is not the step format falls back to null', () => {
  for (const t of ['', null, undefined, 'Add 9 and 15 to get 24.', 'Intro text\n**Step 1: A**\nx', '**Step 2: Skipped one**\nx', '**Step 1: A**\nx\n**Step 3: B**\ny'])
    assert.equal(parseWorkedSteps(t), null, String(t));
});
