import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests against a throwaway database and generated media.
 *   pnpm --filter @kuchbhi/web test:e2e
 * Uses your installed Google Chrome (no browser download). Run `e2e:setup` first
 * (the test script does it for you).
 */
const media = process.env.E2E_MEDIA_ROOT ?? '/tmp/kuchbhi-e2e-media';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3100',
    channel: 'chrome',
    viewport: { width: 1366, height: 900 },
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node --env-file-if-exists=../../.env dist/server.js',
      cwd: '../api',
      url: 'http://localhost:4100/health',
      reuseExistingServer: false,
      env: {
        API_PORT: '4100',
        DISABLE_REDIS: 'true',
        DISABLE_JOBS: 'true',
        MEDIA_ROOT: media,
        APP_URL: 'http://localhost:3100',
        WEB_ORIGIN: 'http://localhost:3100',
        TRANSCODE_DIR: '/tmp/kuchbhi-e2e-transcode',
        LOG_LEVEL: 'warn',
        MONGODB_DB_SUFFIX: '_e2e',
        // Every test signs in from the same machine.
        AUTH_RATE_LIMIT: '200',
      },
    },
    {
      command: 'node .next/standalone/apps/web/server.js',
      url: 'http://localhost:3100/api/health',
      reuseExistingServer: false,
      env: { PORT: '3100', HOSTNAME: '127.0.0.1', API_INTERNAL_URL: 'http://localhost:4100' },
    },
  ],
});
