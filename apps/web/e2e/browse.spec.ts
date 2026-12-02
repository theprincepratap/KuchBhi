import { expect, test } from '@playwright/test';
import { api, signIn } from './helpers';

test('home shows the question, categories and rows', async ({ page }) => {
  await signIn(page);
  await expect(
    page.getByRole('heading', { name: /What do you want to watch today/ }),
  ).toBeVisible();
  await expect(page.locator('section[data-row] h2').first()).toBeVisible();
  // 18+ is never offered while locked.
  await expect(page.getByRole('link', { name: /^18\+/ })).toHaveCount(0);
});

test('info modal, My List and title page', async ({ page }) => {
  await signIn(page);
  await page.goto('/category/movies');
  await page.locator('main [data-card]').first().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Add to My List' }).click();
  await expect(dialog.getByRole('button', { name: 'Remove from My List' })).toBeVisible();
  await page.goto('/my-list');
  await expect(page.locator('main [data-card]')).toHaveCount(1);
});

test('category filters live in the URL', async ({ page }) => {
  await signIn(page);
  await page.goto('/category/short-films');
  await page.getByLabel('Genre').selectOption('fantasy');
  await expect(page).toHaveURL(/genre=fantasy/);
});

test('search tolerates typos and keeps 18+ out', async ({ page }) => {
  await signIn(page);
  const r = await api<{ titles: { name: string }[] }>(page, '/search?q=nosfratu&discover=false');
  expect(r.body.titles.map((t) => t.name)).toContain('Nosferatu');
  const adult = await api<{ titles: unknown[] }>(page, '/search?q=private&discover=false');
  expect(adult.body.titles).toHaveLength(0);
});
