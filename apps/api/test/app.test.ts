import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/config/env';
import { ProviderRegistry } from '../src/providers/registry';
import type { ContentProvider } from '../src/providers/types';

describe('api', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  beforeAll(async () => {
    app = await buildApp(
      loadEnv({ NODE_ENV: 'test', DISABLE_REDIS: 'true', DISABLE_DB: 'true', LOG_LEVEL: 'error' }),
    );
  });
  afterAll(() => app.close());

  it('GET /health', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });

  it('sets security headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('ProviderRegistry license gate', () => {
  const fake = (
    license: ContentProvider['info']['license'],
    caps: ContentProvider['info']['capabilities'],
  ) =>
    ({
      info: {
        id: `p-${license}`,
        name: 'x',
        license,
        licenseNotes: '',
        capabilities: caps,
        enabled: true,
      },
    }) as ContentProvider;

  it('rejects a metadata-only provider that claims streaming', () => {
    expect(() =>
      new ProviderRegistry().register(fake('METADATA_ONLY', ['details', 'stream'])),
    ).toThrow();
  });

  it('ignores pending providers', () => {
    const r = new ProviderRegistry();
    r.register(fake('PENDING', ['stream']));
    expect(r.list()).toHaveLength(0);
  });

  it('accepts licensed streaming providers', () => {
    const r = new ProviderRegistry();
    r.register(fake('LICENSED', ['stream']));
    expect(r.streamProviders()).toHaveLength(1);
  });
});
