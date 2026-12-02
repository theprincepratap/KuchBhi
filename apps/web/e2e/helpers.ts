import { expect, type Page } from '@playwright/test';

export const ADMIN = { email: 'admin@e2e.test', password: 'e2e-admin-pass', accountPin: '1234' };

export async function signIn(page: Page, profile = 'Admin') {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/profiles/);
  await page.getByRole('button', { name: new RegExp(profile) }).click();
  await page.waitForURL(/\/browse|\/onboarding/);
}

/** Call the API from inside the page (same origin, session cookie, CSRF header). */
export function api<T = unknown>(page: Page, path: string, method = 'GET', body?: unknown) {
  return page.evaluate(
    async ([path, method, body]) => {
      const r = await fetch('/api/v1' + path, {
        method,
        headers: { 'content-type': 'application/json', 'x-kb-csrf': '1' },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: r.status, body: (await r.json().catch(() => null)) as unknown };
    },
    [path, method, body] as const,
  ) as Promise<{ status: number; body: T }>;
}

export async function waitPlaying(page: Page, min = 1) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const v = document.querySelector('video');
          return v && !v.paused ? v.currentTime : 0;
        }),
      { timeout: 60_000 },
    )
    .toBeGreaterThan(min);
}
