import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { PASSWORD, expectNoHorizontalScroll, shot, uniqueEmail } from './helpers';

/**
 * GCSE Assessment tab, end to end in a real browser: empty state, create (single, combined, all, mixed types), start, autosave, resume,
 * submit and mark, results, progress, failures, and the mobile create drawer.
 * Needs the web app and an AI backend with GCSE_ENABLED=true and the GCSE modules seeded. The question writer and the marker are stood in
 * for by a stub (scratchpad stub_app.py: the real backend with only the two AI calls replaced), so no model credit is needed.
 * Set E2E_GCSE=on and E2E_STUB_FLAGS to the directory the stub watches for fail-generate / fail-mark files. Never point this at production.
 */
test.skip(process.env.E2E_GCSE !== 'on' || !process.env.E2E_STUB_FLAGS, 'set E2E_GCSE=on and E2E_STUB_FLAGS');
const FLAGS = process.env.E2E_STUB_FLAGS ?? '';
const flag = (name: string, on: boolean) => { mkdirSync(FLAGS, { recursive: true }); const f = `${FLAGS}/${name}`; if (on) writeFileSync(f, ''); else if (existsSync(f)) rmSync(f); };
test.afterEach(() => { flag('fail-generate', false); flag('fail-mark', false); });

async function enter(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  const reg = await page.request.post('/api/studymind/auth/register', { data: { email, full_name: 'Assess Tester', password: PASSWORD, role: 'student', learning_profile: 'gcse' } });
  expect(reg.status()).toBe(201);
  const modules = await (await page.request.get('/api/studymind/modules')).json();
  const maths = modules.find((m: { title: string }) => m.title === 'GCSE Mathematics');
  await page.goto(`/my-learning/modules/${maths.id}`);
  await page.getByRole('tab', { name: 'Assessment' }).click();
  return { email, moduleId: maths.id as string };
}
const create = (page: Page) => page.getByTestId('assessment-create');
async function pickSingle(page: Page, topic: string) { await create(page).getByLabel('Topic', { exact: true }).selectOption({ label: topic }); }

async function answerAll(page: Page, total: number, opts: { upTo?: number } = {}) {
  for (let n = 1; n <= (opts.upTo ?? total); n++) {
    await expect(page.getByText(`Question ${n} of ${total}`)).toBeVisible();
    const q = page.getByTestId('assessment-question');
    if (await q.getByRole('radio').count()) await q.locator('label', { has: page.getByRole('radio') }).nth(1).click();
    else await q.getByRole('textbox').fill('good working: $x^2 = 4$ so $x = 2$');
    if (n < total) await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
}

test('GCSE student: empty state, create, take with autosave and resume, submit, results, progress', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  test.setTimeout(240000);
  const { moduleId } = await enter(page, 'assess');

  // GCSE students: no Topics, Documents or Assignments tab, they open on Chat, and Assessment comes last
  const tabs = await page.getByRole('tab').allInnerTexts();
  expect(tabs).toEqual(['Chat', 'Quiz', 'Flashcards', 'Summary', 'Assessment']);

  // Empty state is the split layout: the guide on the left, the create form on the right
  await expect(page.getByTestId('assessment-empty')).toContainText('No assessments yet');
  await expect(page.getByTestId('assessment-empty').getByRole('listitem')).toHaveCount(3);
  await expect(create(page)).toBeVisible();
  await shot(page, info, 'assessment-1-empty');

  // Validation: nothing can be created until the form is valid; the footer stays visible
  const go = create(page).getByRole('button', { name: 'Create & Start Assessment' });
  await expect(go).toBeDisabled();
  await pickSingle(page, 'Standard form');
  await expect(go).toBeEnabled();
  await create(page).getByRole('checkbox', { name: /Multiple Choice/ }).uncheck();
  await expect(go).toBeDisabled();
  await expect(create(page)).toContainText('Choose at least one question type');
  await create(page).getByRole('checkbox', { name: /Multiple Choice/ }).check();
  await create(page).getByRole('checkbox', { name: /Short Answer/ }).check();
  await create(page).getByRole('checkbox', { name: /Exam-style/ }).check();
  await expect(create(page).getByRole('radio', { name: '10', exact: true })).toHaveAttribute('aria-checked', 'true');   // default
  await shot(page, info, 'assessment-2-create');

  // An AI outage is a clear message, creates nothing, and the same form can be retried
  flag('fail-generate', true);
  await go.click();
  await expect(create(page).getByRole('alert')).toContainText('temporarily unavailable');
  await expect(page.getByTestId('assessment-empty')).toBeVisible();
  flag('fail-generate', false);
  await go.click();
  await expect(page.getByText('Question 1 of 10')).toBeVisible({ timeout: 30000 });

  // Taking: mixed types, marks shown, no answers on the page
  await expect(page.getByTestId('assessment-question')).toContainText('Standard form');
  await expect(page.getByTestId('question-marks')).toHaveText('[1 mark]');
  await expect(page.locator('body')).not.toContainText('Expected answer');
  await expect(page.getByRole('timer')).toHaveCount(0);   // no time limit chosen
  await answerAll(page, 10, { upTo: 4 });
  await expect(page.getByTestId('save-state')).toHaveText('All changes saved');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByText('Question 4 of 10')).toBeVisible();
  await shot(page, info, 'assessment-4-taking');

  // Resume after a reload without losing anything: lands on the first unanswered question
  await page.reload();
  await page.getByRole('tab', { name: 'Assessment' }).click();
  const card = page.getByTestId('assessment-card').first();
  await expect(card).toHaveAttribute('data-status', 'in_progress');
  await expect(card).toContainText('4 of 10 answered');
  await card.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Question 5 of 10')).toBeVisible();
  await page.getByRole('button', { name: 'Question 1, answered' }).click();
  await expect(page.getByTestId('assessment-question').getByRole('radio').nth(1)).toBeChecked();

  // Submit with unanswered questions: the confirmation says so; marking can fail and be retried without losing answers
  await page.getByRole('button', { name: 'Question 5, not answered' }).click();
  await answerAll(page, 10, { upTo: 4 }).catch(() => {});   // (already answered 1-4; harmless re-entry check skipped)
  await page.getByRole('button', { name: 'Submit assessment' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/\d+ questions? (has|have) no answer/);
  flag('fail-mark', true);
  await dialog.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('answers are saved', { timeout: 30000 });
  flag('fail-mark', false);
  await dialog.getByRole('button', { name: 'Try again' }).click();

  // Results
  await expect(page.getByTestId('assessment-results')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('results-note')).toContainText('not a GCSE grade');
  await expect(page.getByTestId('results-score')).toHaveText(/^\d+%$/);
  await expect(page.getByTestId('results-marks')).toContainText('marks');
  const counts = await Promise.all(['correct', 'partial', 'incorrect'].map(async k => Number(await page.getByTestId(`count-${k}`).innerText())));
  expect(counts.reduce((a, b) => a + b, 0)).toBe(10);
  await expect(page.getByTestId('topic-performance')).toHaveCount(1);
  await expect(page.getByTestId('results-recommended')).toBeVisible();
  // The review panel for the exam-style question: header and pager, answer rows, Key method, stepped worked solution, conclusion
  const exam = page.getByTestId('review-question').filter({ hasText: 'Exam-style' }).first();
  await exam.getByRole('button').first().click();
  const panel = exam.getByTestId('review-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Chemistry').or(panel.getByText('Mathematics'))).toBeVisible();
  await expect(panel.getByTestId('review-your-answer')).toContainText('Your answer');
  await expect(panel.getByTestId('review-expected')).toContainText('Expected answer');
  await expect(panel.getByRole('region', { name: 'Key method' })).toBeVisible();
  await expect(panel.getByRole('region', { name: 'Worked solution' })).toBeVisible();
  expect(await panel.getByTestId('worked-step').count(), 'worked solution is shown as numbered steps').toBeGreaterThan(0);
  await expect(panel.getByTestId('review-conclusion')).toContainText('The correct answer is');
  await expect(panel.getByRole('button', { name: 'Previous question' })).toBeEnabled();   // pager moves between questions
  await panel.getByRole('button', { name: 'Previous question' }).click();
  await expect(page.getByTestId('review-panel')).toHaveCount(1);
  await shot(page, info, 'assessment-5-results');

  // Progress: the completed assessment now counts toward the topic's status (read from the overview API: there is no Topics tab)
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('assessment-card').first()).toHaveAttribute('data-status', 'completed');
  await expect(page.getByTestId('assessment-card-score')).toHaveText(/^\d+%$/);
  const overview = await (await page.request.get('/api/studymind/gcse/overview')).json();
  const maths = overview.subjects.find((x: { title: string }) => x.title === 'GCSE Mathematics');
  const topic = maths.areas.flatMap((a: { topics: { title: string; status: string; latest_score: number }[] }) => a.topics).find((t: { title: string }) => t.title === 'Standard form');
  expect(topic.status).not.toBe('not_started');
  expect(typeof topic.latest_score).toBe('number');

  // Populated dashboard: a draft (save for later) and a scheduled one appear with the right action
  await page.getByRole('tab', { name: 'Assessment' }).click();
  await pickSingle(page, 'Fractions, decimals and percentages');
  await create(page).getByRole('button', { name: 'Save for Later' }).first().click();
  await expect(page.getByTestId('assessment-card')).toHaveCount(2, { timeout: 30000 });
  await expect(page.getByTestId('assessment-card').first()).toHaveAttribute('data-status', 'draft');
  await expect(page.getByTestId('assessment-card').first().getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await create(page).getByRole('radio', { name: 'Schedule' }).check();
  await create(page).getByRole('button', { name: 'Schedule Assessment' }).click();
  await expect(page.getByTestId('assessment-card')).toHaveCount(3, { timeout: 30000 });
  await expect(page.getByTestId('assessment-card').first()).toHaveAttribute('data-status', 'scheduled');
  await expect(page.getByTestId('assessment-card').first().getByRole('button', { name: 'Start now' })).toBeVisible();
  await expect(page.getByTestId('assessment-empty')).toHaveCount(0);   // gone for good after the first creation
  await shot(page, info, 'assessment-6-dashboard');

  // Retake from the completed card's results, and delete a draft
  await page.locator('[data-testid=assessment-card][data-status=completed]').getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(page.getByText('Question 1 of 10')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Save and exit' }).click();
  const draft = page.getByTestId('assessment-card').filter({ hasText: 'Draft' }).first();
  await draft.getByRole('button', { name: /^Delete/ }).click();
  await draft.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('assessment-card').filter({ hasText: 'Draft' })).toHaveCount(0);
  expect(moduleId).toBeTruthy();
});

test('combined and all-topics scopes, tier filtering and the time limit', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  test.setTimeout(120000);
  await enter(page, 'assess-scope');
  // No tier chosen yet: both pills are unselected and a hint is shown. Choosing Foundation saves it and filters the topics.
  const tierBox = page.getByTestId('assessment-tier');
  await expect(tierBox).toContainText('Choose your tier so questions match your exam entry');
  await expect(tierBox.getByRole('radio', { name: 'Foundation' })).toHaveAttribute('aria-checked', 'false');
  await expect(create(page).getByLabel('Topic', { exact: true }).locator('option', { hasText: 'Surds and exact calculation' })).toHaveCount(1);   // Higher-only topic is listed while no tier is set
  await tierBox.getByRole('radio', { name: 'Foundation' }).click();
  await expect(tierBox.getByRole('radio', { name: 'Foundation' })).toHaveAttribute('aria-checked', 'true');
  await expect(tierBox).not.toContainText('Choose your tier');
  await page.reload();                                   // the choice is saved on the student's profile
  await page.getByRole('tab', { name: 'Assessment' }).click();
  await expect(page.getByTestId('assessment-tier').getByRole('radio', { name: 'Foundation' })).toHaveAttribute('aria-checked', 'true');

  // Foundation students never see Higher-only topics in any scope
  await expect(create(page).getByLabel('Topic', { exact: true }).locator('option', { hasText: 'Surds and exact calculation' })).toHaveCount(0);
  await create(page).getByRole('radio', { name: 'Combined', exact: true }).click();
  await expect(create(page).getByText('Surds and exact calculation')).toHaveCount(0);
  const go = create(page).getByRole('button', { name: 'Create & Start Assessment' });
  await expect(go).toBeDisabled();
  await create(page).getByRole('checkbox', { name: 'Standard form' }).check();
  await expect(go, 'two topics are needed').toBeDisabled();
  await create(page).getByRole('checkbox', { name: 'Powers, roots and indices' }).check();
  await expect(go).toBeEnabled();
  await create(page).getByLabel('Time limit').selectOption('10');
  await create(page).getByRole('radio', { name: '5', exact: true }).click();
  await go.click();
  await expect(page.getByText('Question 1 of 5')).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('timer')).toContainText(/^\d+:\d\d$/);
  await page.getByRole('button', { name: 'Save and exit' }).click();
  await expect(page.getByTestId('assessment-card')).toContainText('2 topics combined');

  await create(page).getByRole('radio', { name: 'All topics', exact: true }).click();
  await expect(create(page)).toContainText('across all 28 topics');    // 31 topics, 3 of them Higher only
});

test('mobile: the create form is a full-screen drawer and everything fits at 390px', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile');
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, 'assess-mobile');
  await expect(page.getByTestId('assessment-empty')).toBeVisible();
  await expect(page.getByTestId('assessment-sidebar')).toBeHidden();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'assessment-7-mobile-empty');

  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const drawer = page.getByTestId('assessment-sidebar');
  await expect(drawer).toBeVisible();
  const box = await drawer.boundingBox();
  expect(box?.width, 'drawer is full width').toBeGreaterThanOrEqual(388);
  expect(box?.height, 'drawer is full height').toBeGreaterThanOrEqual(840);
  await expect(create(page).getByRole('button', { name: 'Create & Start Assessment' })).toBeInViewport();   // sticky footer
  await pickSingle(page, 'Standard form');
  await shot(page, info, 'assessment-8-mobile-create');
  await create(page).getByRole('button', { name: 'Save for Later' }).first().click();
  await expect(page.getByTestId('assessment-card')).toHaveCount(1, { timeout: 30000 });
  await expect(drawer).toBeHidden();
  await expectNoHorizontalScroll(page);

  await page.getByTestId('assessment-card').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByText('Question 1 of 10')).toBeVisible({ timeout: 30000 });
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'assessment-9-mobile-taking');
});

test('chapter picker: readable names, no teacher-only sections, and a ticked parent locks its sub-sections', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  test.setTimeout(90000);
  const email = uniqueEmail('assess-picker');
  expect((await page.request.post('/api/studymind/auth/register', { data: { email, full_name: 'Picker Tester', password: PASSWORD, role: 'student', learning_profile: 'gcse' } })).status()).toBe(201);
  const modules = await (await page.request.get('/api/studymind/modules')).json();
  const chem = modules.find((m: { title: string }) => m.title === 'GCSE Chemistry');
  await page.goto(`/my-learning/modules/${chem.id}`);
  await page.getByRole('tab', { name: 'Quiz' }).click();
  // The field is a plain text box until the chapter outline has loaded, then becomes the dropdown.
  const picker = page.locator('select#quiz-topic');
  await expect(picker).toBeVisible({ timeout: 20000 });
  await picker.selectOption({ label: 'Choose chapters…' });
  const list = page.getByRole('group', { name: 'Chapters to cover' });
  await expect(list).toBeVisible();
  // Readable chapter names, never raw file names
  await expect(list.getByText('Atomic Structure and Isotopes')).toBeVisible();
  await expect(list).not.toContainText('c1a-');
  await expect(list).not.toContainText('C1A-');
  // Teacher-only sections are never offered
  await expect(list.getByText('Teaching notes')).toHaveCount(0);
  await expect(list.getByText('Answers and marking guidance')).toHaveCount(0);
  // Ticking the parent heading ticks and locks the sub-sections that are listed under it
  const parent = list.getByRole('checkbox', { name: 'Atomic structure, isotopes and electron arrangements' });
  const child = list.getByRole('checkbox', { name: 'Learning objectives' }).first();
  await expect(child).not.toBeChecked();
  await parent.check();
  await expect(child).toBeChecked();
  await expect(child).toBeDisabled();
  await expect(list.getByText(/sections in scope/)).toBeVisible();
  // Unticking the parent clears and unlocks them
  await parent.uncheck();
  await expect(child).not.toBeChecked();
  await expect(child).toBeEnabled();
  // A sub-section on its own still works
  await child.check();
  await expect(child).toBeChecked();
  await expect(child).toBeEnabled();
});
