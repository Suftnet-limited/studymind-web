import { test, expect } from '@playwright/test';
import { PASSWORD, uniqueEmail } from './helpers';

/**
 * GCSE pathway, UI level. Run with the web app AND the AI backend on the same flag value:
 *   E2E_GCSE=on   (GCSE_ENABLED=true on both)    E2E_GCSE=off   (GCSE_ENABLED=false on both)
 * Skipped when E2E_GCSE is unset, so ordinary runs are unaffected. Never point this at production.
 */
const mode = process.env.E2E_GCSE;
test.skip(mode !== 'on' && mode !== 'off', 'set E2E_GCSE=on or off');

test.describe('GCSE enabled', () => {
  test.skip(mode !== 'on', 'flag is off');

  test('GCSE Student sign-up enrols the student; personal modules and Join course are both available', async ({ page, request }) => {
    const config = await (await request.get('/api/studymind/auth/config')).json();
    expect(config.gcse_enabled).toBe(true);

    await page.goto('/my-learning/register');
    await expect(page.locator('#account-type option')).toContainText(['Student', 'Lecturer', 'GCSE Student']);
    await page.getByLabel('Full name').fill('Sam Student');
    await page.getByLabel('Email').fill(uniqueEmail('gcse'));
    await page.getByLabel('Password').fill(PASSWORD);
    await page.locator('#account-type').selectOption({ label: 'GCSE Student' });
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL(url => url.pathname === '/my-learning');

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Create a module').first()).toBeVisible();
    await expect(page.getByText('Join a course').first()).toBeVisible();
    const overview = await (await page.request.get('/api/studymind/learning-overview')).json();
    expect(overview.user.role).toBe('student');
    expect(overview.user.learning_profile?.type).toBe('gcse');
  });

  test('a GCSE sign-up must be a student account', async ({ request }) => {
    const res = await request.post('/api/studymind/auth/register', {
      data: { email: uniqueEmail('gcse-bad'), full_name: 'Bad Role', password: PASSWORD, role: 'lecturer', learning_profile: 'gcse' },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe('GCSE disabled', () => {
  test.skip(mode !== 'off', 'flag is on');

  test('the sign-up page does not offer GCSE and a direct sign-up is refused', async ({ page, request }) => {
    const config = await (await request.get('/api/studymind/auth/config')).json();
    expect(config.gcse_enabled).toBe(false);

    await page.goto('/my-learning/register?gcse=internal');
    await expect(page.locator('#account-type')).toBeVisible();
    await expect(page.locator('#account-type option', { hasText: 'GCSE Student' })).toHaveCount(0);

    const email = uniqueEmail('gcse-closed');
    const res = await request.post('/api/studymind/auth/register', {
      data: { email, full_name: 'Direct Try', password: PASSWORD, role: 'student', learning_profile: 'gcse' },
    });
    expect(res.status()).toBe(403);
    // and nothing was created: the same address can still be refused (not "already registered")
    expect((await request.post('/api/studymind/auth/login', { data: { email, password: PASSWORD } })).status()).toBe(401);
  });
});
