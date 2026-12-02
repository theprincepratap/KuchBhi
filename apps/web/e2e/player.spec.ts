import { expect, test } from '@playwright/test';
import { api, signIn, waitPlaying } from './helpers';

test('direct play saves progress and resumes', async ({ page }) => {
  await signIn(page);
  await page.goto('/watch/e2e-direct-2020');
  await waitPlaying(page, 1);
  await page.evaluate(() => {
    document.querySelector('video')!.currentTime = 15;
  });
  await waitPlaying(page, 15.5);
  await page.keyboard.press('k'); // pause → saves
  const id = (await api<{ title: { id: string } }>(page, '/play/e2e-direct-2020')).body.title.id;
  await expect
    .poll(
      async () =>
        (await api<{ latest: { positionSec: number } | null }>(page, `/progress/${id}`)).body.latest
          ?.positionSec ?? 0,
    )
    .toBeGreaterThan(14);
  await page.goto('/watch/e2e-direct-2020');
  await expect(page.getByText(/Resumed at/)).toBeVisible();
});

test('MKV is repackaged to HLS and plays', async ({ page }) => {
  await signIn(page);
  const info = await api<{ source: { mode: string } }>(page, '/play/e2e-2021');
  expect(info.body.source.mode).toBe('hls');
  await page.goto('/watch/e2e-2021');
  await waitPlaying(page, 1);
});

test('Skip Intro jumps past the intro', async ({ page }) => {
  await signIn(page);
  await page.goto('/watch/e2e-show?s=1&e=1');
  await waitPlaying(page, 0.3);
  await page.evaluate(() => {
    document.querySelector('video')!.currentTime = 3;
  });
  await page.mouse.move(400, 300);
  await page.getByRole('button', { name: 'Skip Intro' }).click();
  expect(
    await page.evaluate(() => document.querySelector('video')!.currentTime),
  ).toBeGreaterThanOrEqual(6);
});

test('stream links are signed', async ({ page }) => {
  await signIn(page);
  const forged = await page.evaluate(
    async () =>
      (
        await fetch(
          '/api/v1/stream/local?ref=movies%2FE2E%20Direct%20(2020).mp4&exp=9999999999999&sig=forged',
        )
      ).status,
  );
  expect(forged).toBe(403);
});
