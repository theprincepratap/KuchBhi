import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('admin dashboard tabs load', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Hours watched per day' })).toBeVisible();
  for (const tab of ['Library', 'Reports', 'Categories', 'People & invites', 'Activity']) {
    await page.getByRole('link', { name: tab }).click();
    await expect(page.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
  }
});
