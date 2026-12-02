/**
 * End-to-end auth/profile/18+ flow against a real MongoDB.
 * Runs only when TEST_MONGODB_URI is set (its database is dropped afterwards).
 */
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { hashSecret } from '../src/auth/crypto';
import { loadEnv } from '../src/config/env';
import { Category, Profile, Title, User } from '../src/db/models';

const uri = process.env.TEST_MONGODB_URI;

describe.skipIf(!uri)('auth, profiles and 18+ flow', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const jar: Record<string, string> = {};

  type Opts = { as?: string; body?: unknown; csrf?: boolean };
  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    o: Opts = {},
  ) => {
    const res = await app.inject({
      method,
      url,
      payload: o.body as object | undefined,
      headers: {
        ...(o.csrf === false || method === 'GET' ? {} : { 'x-kb-csrf': '1' }),
        ...(o.as && jar[o.as] ? { cookie: `kb_session=${jar[o.as]}` } : {}),
      },
    });
    const set = res.cookies.find((c) => c.name === 'kb_session');
    if (set && o.as) jar[o.as] = set.value;
    return { status: res.statusCode, body: res.body ? res.json() : null };
  };

  beforeAll(async () => {
    app = await buildApp(
      loadEnv({
        NODE_ENV: 'test',
        DISABLE_REDIS: 'true',
        DISABLE_JOBS: 'true',
        LOG_LEVEL: 'error',
        MONGODB_URI: uri,
        APP_URL: 'http://kb.test',
      }),
    );
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.syncIndexes(),
      Profile.syncIndexes(),
      Category.syncIndexes(),
      Title.syncIndexes(),
    ]);
    const t = (
      slug: string,
      maturity: 'KIDS' | 'TEEN' | 'ADULT_GENERAL' | 'ADULT_18_PLUS',
      categories: string[],
      extra = {},
    ) => ({
      slug,
      name: slug,
      kind: 'MOVIE' as const,
      maturity,
      categories,
      ...extra,
    });
    await Title.create([
      t('cartoon', 'KIDS', ['kids', 'movies']),
      t('thriller', 'ADULT_GENERAL', ['movies']),
      t('locked-film', 'ADULT_18_PLUS', ['adult']),
      t('gone-film', 'TEEN', ['movies'], { missing: true }),
    ]);
    await Category.create([
      { slug: 'movies', name: 'Movies', icon: '🎬', gradient: ['#000', '#111'], order: 1 },
      {
        slug: 'kids',
        name: 'Kids',
        icon: '🧸',
        gradient: ['#000', '#111'],
        order: 2,
        kidsSafe: true,
      },
      {
        slug: 'adult',
        name: '18+',
        icon: '🔞',
        gradient: ['#000', '#111'],
        order: 3,
        requiresAdult: true,
        maxMaturity: 'ADULT_18_PLUS',
      },
    ]);
    const admin = await User.create({
      email: 'admin@kb.test',
      name: 'Admin',
      passwordHash: await hashSecret('admin-pass-1'),
      role: 'ADMIN',
      adultConfirmed: true,
    });
    await Profile.create({ userId: admin._id, name: 'Admin' });
  }, 60_000);

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await app.close();
  });

  it('rejects mutations without the CSRF header', async () => {
    const r = await call('POST', '/v1/auth/login', {
      body: { email: 'admin@kb.test', password: 'admin-pass-1' },
      csrf: false,
    });
    expect(r.status).toBe(403);
  });

  it('rejects a wrong password, accepts the right one', async () => {
    expect(
      (
        await call('POST', '/v1/auth/login', {
          as: 'admin',
          body: { email: 'admin@kb.test', password: 'nope' },
        })
      ).status,
    ).toBe(401);
    const ok = await call('POST', '/v1/auth/login', {
      as: 'admin',
      body: { email: 'ADMIN@kb.test', password: 'admin-pass-1' },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ role: 'ADMIN', adultConfirmed: true });
    expect(JSON.stringify(ok.body)).not.toContain('scrypt');
  });

  let inviteCode = '';
  it('admin invites a friend; the friend registers once', async () => {
    const inv = await call('POST', '/v1/admin/invites', {
      as: 'admin',
      body: { email: 'friend@kb.test', adultConfirmed: false },
    });
    expect(inv.status).toBe(201);
    inviteCode = inv.body.link.split('/join/')[1];
    expect((await call('GET', `/v1/invites/${inviteCode}`)).body.email).toBe('friend@kb.test');

    const wrongEmail = await call('POST', '/v1/auth/register', {
      as: 'friend',
      body: { code: inviteCode, name: 'Friend', email: 'x@kb.test', password: 'friend-pass' },
    });
    expect(wrongEmail.status).toBe(400);
    const reg = await call('POST', '/v1/auth/register', {
      as: 'friend',
      body: {
        code: inviteCode,
        name: 'Friend One',
        email: 'friend@kb.test',
        password: 'friend-pass',
      },
    });
    expect(reg.status).toBe(201);
    const again = await call('POST', '/v1/auth/register', {
      body: { code: inviteCode, name: 'X', email: 'friend2@kb.test', password: 'friend-pass' },
    });
    expect(again.status).toBe(404);
  });

  it('members cannot use admin routes', async () => {
    expect((await call('POST', '/v1/admin/invites', { as: 'friend', body: {} })).status).toBe(403);
  });

  let kidsId = '';
  let mainId = '';
  it('Kids profile needs an account PIN first, and leaving it needs that PIN', async () => {
    const profiles = await call('GET', '/v1/profiles', { as: 'admin' });
    mainId = profiles.body.profiles[0].id;
    expect(
      (await call('POST', '/v1/profiles', { as: 'admin', body: { name: 'Kiddo', isKids: true } }))
        .status,
    ).toBe(428);
    expect(
      (
        await call('PUT', '/v1/account/pin', {
          as: 'admin',
          body: { password: 'admin-pass-1', pin: '4321' },
        })
      ).status,
    ).toBe(200);
    // Session is re-read per request, so hasAccountPin is now true.
    const kids = await call('POST', '/v1/profiles', {
      as: 'admin',
      body: { name: 'Kiddo', isKids: true, avatar: 'avatar-3' },
    });
    expect(kids.status).toBe(201);
    kidsId = kids.body.profile.id;

    expect(
      (await call('POST', `/v1/profiles/${kidsId}/select`, { as: 'admin', body: {} })).status,
    ).toBe(200);
    const cats = await call('GET', '/v1/categories', { as: 'admin' });
    expect(cats.body.categories.map((c: { slug: string }) => c.slug)).toEqual(['kids']);
    // Kids can't manage profiles or reach admin routes.
    expect(
      (await call('POST', '/v1/profiles', { as: 'admin', body: { name: 'Sneaky' } })).status,
    ).toBe(403);
    expect((await call('GET', '/v1/admin/users', { as: 'admin' })).status).toBe(403);
    // Leaving Kids needs the account PIN.
    const noPin = await call('POST', `/v1/profiles/${mainId}/select`, { as: 'admin', body: {} });
    expect(noPin.status).toBe(401);
    expect(noPin.body.message).toBe('ACCOUNT_PIN_REQUIRED');
    expect(
      (
        await call('POST', `/v1/profiles/${mainId}/select`, {
          as: 'admin',
          body: { accountPin: '0000' },
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await call('POST', `/v1/profiles/${mainId}/select`, {
          as: 'admin',
          body: { accountPin: '4321' },
        })
      ).status,
    ).toBe(200);
  });

  it('18+ needs a confirmed account, the profile switch, and the PIN unlock', async () => {
    // Friend is not confirmed 18+.
    const friendProfiles = await call('GET', '/v1/profiles', { as: 'friend' });
    const friendMain = friendProfiles.body.profiles[0].id;
    expect(
      (
        await call('PUT', `/v1/profiles/${friendMain}/adult`, {
          as: 'friend',
          body: { enabled: true, password: 'friend-pass', adultPin: '1111' },
        })
      ).status,
    ).toBe(403);
    // Kids profile can never enable it.
    expect(
      (
        await call('PUT', `/v1/profiles/${kidsId}/adult`, {
          as: 'admin',
          body: { enabled: true, password: 'admin-pass-1', adultPin: '1111' },
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await call('PUT', `/v1/profiles/${mainId}/adult`, {
          as: 'admin',
          body: { enabled: true, password: 'admin-pass-1', adultPin: '1111' },
        })
      ).status,
    ).toBe(200);
    const slugs = async () =>
      (await call('GET', '/v1/categories', { as: 'admin' })).body.categories.map(
        (c: { slug: string }) => c.slug,
      );
    expect(await slugs()).not.toContain('adult'); // enabled but still locked
    expect(
      (await call('POST', '/v1/adult/unlock', { as: 'admin', body: { pin: '9999' } })).status,
    ).toBe(401);
    expect(
      (await call('POST', '/v1/adult/unlock', { as: 'admin', body: { pin: '1111' } })).status,
    ).toBe(200);
    expect(await slugs()).toContain('adult');
    // Switching profile re-locks.
    await call('POST', `/v1/profiles/${kidsId}/select`, { as: 'admin', body: {} });
    await call('POST', `/v1/profiles/${mainId}/select`, {
      as: 'admin',
      body: { accountPin: '4321' },
    });
    expect(await slugs()).not.toContain('adult');
  });

  it('catalog routes apply the viewer filter on the server', async () => {
    const slugs = async (as: string, url: string) =>
      ((await call('GET', url, { as })).body.items as { slug: string }[]).map((i) => i.slug).sort();
    // Admin on main profile, 18+ locked (switching re-locked it above).
    expect(await slugs('admin', '/v1/titles')).toEqual(['cartoon', 'thriller']); // no 18+, no missing files
    expect(await slugs('admin', '/v1/titles?category=adult')).toEqual([]);
    expect((await call('GET', '/v1/titles/locked-film', { as: 'admin' })).status).toBe(404);
    // Unlock: now visible, by list, category and slug.
    await call('POST', '/v1/adult/unlock', { as: 'admin', body: { pin: '1111' } });
    expect(await slugs('admin', '/v1/titles?category=adult')).toEqual(['locked-film']);
    expect((await call('GET', '/v1/titles/locked-film', { as: 'admin' })).status).toBe(200);
    // Kids: only KIDS titles, and direct links to anything else 404.
    await call('POST', `/v1/profiles/${kidsId}/select`, { as: 'admin', body: {} });
    expect(await slugs('admin', '/v1/titles')).toEqual(['cartoon']);
    expect(await slugs('admin', '/v1/titles?category=movies')).toEqual([]); // movies isn't a kids category
    expect((await call('GET', '/v1/titles/thriller', { as: 'admin' })).status).toBe(404);
    expect((await call('GET', '/v1/titles/locked-film', { as: 'admin' })).status).toBe(404);
    expect((await call('GET', '/v1/admin/library', { as: 'admin' })).status).toBe(403);
    await call('POST', `/v1/profiles/${mainId}/select`, {
      as: 'admin',
      body: { accountPin: '4321' },
    });
    // Admin library status works for the admin, not for members.
    expect((await call('GET', '/v1/admin/library', { as: 'admin' })).status).toBe(200);
    expect((await call('GET', '/v1/admin/providers', { as: 'friend' })).status).toBe(403);
  });

  it('saves onboarding preferences', async () => {
    const r = await call('PUT', `/v1/profiles/${mainId}/preferences`, {
      as: 'admin',
      body: { categories: ['movies'], languages: ['hi', 'en'], genres: ['action'] },
    });
    expect(r.status).toBe(200);
    expect(r.body.profile).toMatchObject({
      onboarded: true,
      preferences: { languages: ['hi', 'en'] },
    });
  });

  it('logout ends the session', async () => {
    await call('POST', '/v1/auth/logout', { as: 'friend' });
    expect((await call('GET', '/v1/auth/me', { as: 'friend' })).status).toBe(401);
  });
});
