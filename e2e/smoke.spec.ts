// Run with `npm run e2e`. playwright.config.ts supplies throwaway credentials and requires TEST_DATABASE_URL (a *_test database).
import { createHmac, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';
const secret = process.env['SESSION_SECRET'] ?? '';
const HOSTILE = 'Mallory <img src=x onerror="window.__pwned=1">';
const db = new pg.Client({ connectionString: process.env['DATABASE_URL'] });
test.beforeAll(async () => {
  await db.connect();
  // Other suites and earlier runs share this *_test database: start from a directory that holds only this file's fixtures.
  await db.query(`update members set status = 'visitor' where status = 'alumni' and id not like 'e2e-%'`);
  await db.query(`insert into members (id, name, status, listed, grad_year, currently) values ('e2e-mallory', $1, 'alumni', true, 2021, 'Engineer') on conflict (id) do update set name = $1, status = 'alumni', listed = true`, [HOSTILE]);
  await db.query(`insert into members (id, name, status, listed, grad_year) values ('e2e-ada', 'Ada E2E', 'alumni', true, 2020) on conflict (id) do update set status = 'alumni', listed = true`);
  await db.query(`insert into members (id, name) values ('e2e-plain', 'Plain Member') on conflict (id) do nothing`);
  await db.query(`insert into members (id, name) values ('e2e-admin', 'Admin E2E') on conflict (id) do nothing`);
});
test.afterAll(async () => { await db.end(); });
const login = async (uid: string) => {
  const sid = randomUUID();
  await db.query(`insert into session (sid, sess, expire) values ($1, $2::json, now() + interval '1 hour')`, [sid, JSON.stringify({ cookie: { originalMaxAge: 3_600_000, httpOnly: true, path: '/' }, uid })]);
  return `s:${sid}.${createHmac('sha256', secret).update(sid).digest('base64').replace(/=+$/, '')}`;
};
test('signed-out visitors see a sign-in prompt and are sent to sign in for staff pages', async ({ page }) => {
  await page.route('https://auth.hackclub.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', body: 'auth' }));
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in with Hack Club to apply' })).toBeVisible();
  await page.goto('/admin');
  await expect(page).toHaveURL(/auth\.hackclub\.com|\/auth\/login/);
});
test('a signed-in non-staff member gets 403 on the staff console', async ({ page, context }) => {
  await context.addCookies([{ name: 'hca', value: await login('e2e-plain'), url: 'http://localhost:3100' }]);
  const res = await page.goto('/admin');
  expect(res?.status()).toBe(403);
});
test('a slow earlier profile response never overwrites a newer selection', async ({ page }) => {
  await page.route('**/directory/e2e-ada/card.json', async route => { await new Promise(r => setTimeout(r, 1000)); try { await route.continue(); } catch { /* request was aborted by the client */ } });
  await page.goto('/directory');
  await page.getByRole('button', { name: 'View full profile' }).first().click();      // Ada: slow
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Next' }).click();                            // Mallory: fast
  const heading = dialog.getByRole('heading', { level: 2 });
  await expect(heading).toHaveText(HOSTILE);
  await page.waitForTimeout(1500);                                                       // let the slow response finish
  await expect(heading).toHaveText(HOSTILE);
});
test('profile popup renders hostile names as text and never executes them', async ({ page }) => {
  await page.goto('/directory');
  await page.getByRole('button', { name: 'View full profile' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(HOSTILE);
  expect(await page.evaluate(() => (globalThis as { __pwned?: number }).__pwned)).toBeUndefined();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('the real homepage loads its stylesheet, script and images with no failed requests', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', r => { const u = new URL(r.url()); if (u.origin === 'http://localhost:3100' && r.status() >= 400 && !u.pathname.startsWith('/fonts/')) failed.push(`${r.status()} ${u.pathname}`); });
  page.on('pageerror', e => failed.push(`script error: ${e.message}`));
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('still building');
  await page.waitForLoadState('networkidle');
  expect(await page.locator('link[rel=stylesheet]').count()).toBeGreaterThan(0);
  expect(failed).toEqual([]);
});
test('navigation reaches the directory and the sign-in link points at Hack Club Auth', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Browse alumni' }).click();
  await expect(page).toHaveURL(/\/directory$/);
  await expect(page.getByRole('heading', { name: 'Alumni network' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in with Hack Club' })).toHaveAttribute('href', '/auth/login');
});
test('unknown routes return a plain 404', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page.locator('body')).toContainText('Not found.');
});
test('unsigned webhooks and cross-site writes are rejected', async ({ request }) => {
  expect((await request.post('/hooks/fillout', { data: { submission: {} } })).status()).toBe(401);
  expect((await request.post('/profile', { form: { bio: 'x' } })).status()).toBe(403);
});
test('the profile form reports a validation error, keeps the input, then saves', async ({ page, context }) => {
  await context.addCookies([{ name: 'hca', value: await login('e2e-plain'), url: 'http://localhost:3100' }]);
  await page.goto('/profile');
  await page.getByLabel('Class year').fill('1850');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Enter a four-digit year between 1990 and 2100.')).toBeVisible();
  await expect(page.getByLabel('Class year')).toHaveValue('1850');
  await page.getByLabel('Class year').fill('2021');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
});
test('staff add an alumnus and the entry appears in the directory like any other', async ({ page, context }) => {
  await context.addCookies([{ name: 'hca', value: await login('e2e-admin'), url: 'http://localhost:3100' }]);
  const name = `Grace ${randomUUID().slice(0, 8)}`;
  await page.goto('/admin/add');
  await page.getByRole('button', { name: 'Add to directory' }).click();                // the browser blocks an empty name
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Class year').fill('2019');
  await page.getByRole('button', { name: 'Add to directory' }).click();
  await expect(page.getByText('Added to the directory.')).toBeVisible();
  await page.goto(`/directory?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole('heading', { name })).toBeVisible();
});
