import { expect, test } from '@playwright/test';
import { ADMIN, api, signIn } from './helpers';

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/browse');
  await expect(page).toHaveURL(/\/login\?next=%2Fbrowse/);
});

test('wrong password is rejected, right one signs in', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Wrong email or password')).toBeVisible();
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: "Who's watching?" })).toBeVisible();
});

test('leaving a Kids profile needs the account PIN', async ({ page }) => {
  await signIn(page, 'Little');
  await expect(page.getByRole('link', { name: 'KIDS · Exit' })).toBeVisible();
  await page.goto('/profiles');
  await page.getByRole('button', { name: /^Admin/ }).click();
  await expect(page.getByText('Leaving the Kids profile')).toBeVisible();
  for (const d of ADMIN.accountPin)
    await page
      .getByRole('group', { name: 'Keypad' })
      .getByRole('button', { name: d, exact: true })
      .click();
  await page.waitForURL(/\/browse/);
});

test('Kids profiles only reach kids titles, even by direct link', async ({ page }) => {
  await signIn(page, 'Little');
  const titles = await api<{ items: { maturity: string }[] }>(page, '/titles?limit=60');
  expect(titles.body.items.length).toBeGreaterThan(0);
  expect(titles.body.items.every((t) => t.maturity === 'KIDS')).toBe(true);
  expect((await api(page, '/titles/e2e-direct-2020')).status).toBe(404);
  expect((await api(page, '/play/e2e-direct-2020')).status).toBe(404);
  expect((await api(page, '/admin/overview')).status).toBe(403);
});

test('mutations without the CSRF header are refused', async ({ page }) => {
  await signIn(page);
  const status = await page.evaluate(
    async () => (await fetch('/api/v1/my-list/000000000000000000000000', { method: 'PUT' })).status,
  );
  expect(status).toBe(403);
});
