/**
 * Prepares a throwaway environment for the Playwright tests:
 * - database "<your db>_e2e" (dropped and re-seeded every run; your real data is untouched)
 * - a tiny generated media library (ffmpeg) in E2E_MEDIA_ROOT
 * - an admin account admin@e2e.test / e2e-admin-pass with account PIN 1234
 *   pnpm --filter @kuchbhi/api e2e:setup
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { hashSecret } from '../auth/crypto';
import { loadEnv, withDbSuffix } from '../config/env';
import { connectDb, disconnectDb } from '../db/connection';
import * as Mo from '../db/models';
import { categories, genres, languages, sampleTitles } from '../db/seed/data';
import { scanLibrary } from '../library/scanner';

const env = loadEnv();
const uri = withDbSuffix(env.MONGODB_URI, '_e2e');
if (!new URL(uri).pathname.endsWith('_e2e'))
  throw new Error('Refusing to run: the e2e database name must end in _e2e');
const media = process.env.E2E_MEDIA_ROOT ?? '/tmp/kuchbhi-e2e-media';
const ff = env.FFMPEG_PATH;

console.log('generating test media in', media);
rmSync(media, { recursive: true, force: true });
const gen = (out: string, extra: string[], seconds: number, size = '640x360') => {
  mkdirSync(join(out, '..'), { recursive: true });
  execFileSync(ff, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    `testsrc2=size=${size}:rate=24:duration=${seconds}`,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=440:duration=${seconds}`,
    ...extra,
    out,
  ]);
};
gen(
  join(media, 'movies/E2E Direct (2020).mp4'),
  ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'],
  30,
);
gen(
  join(media, 'movies/E2E Remux (2021).mkv'),
  ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac'],
  20,
);
for (const e of [1, 2])
  gen(
    join(media, `web-series/E2E Show/Season 1/E2E Show - S01E0${e}.mp4`),
    ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'],
    20,
  );
gen(
  join(media, 'kids/E2E Cartoon (2019).mp4'),
  ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'],
  10,
);
gen(
  join(media, 'adult/E2E Private (2024).mp4'),
  ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'],
  10,
);

const mongoose = await connectDb(uri);
await mongoose.connection.dropDatabase();
for (const m of Object.values(Mo))
  if (typeof m === 'function' && 'syncIndexes' in m)
    await (m as { syncIndexes: () => Promise<unknown> }).syncIndexes();
await Mo.Category.insertMany(categories.map((c, i) => ({ ...c, order: i + 1 })));
await Mo.Genre.insertMany(genres);
await Mo.Language.insertMany(languages);
await Mo.Title.insertMany(sampleTitles);
const admin = await Mo.User.create({
  email: 'admin@e2e.test',
  name: 'E2E Admin',
  passwordHash: await hashSecret('e2e-admin-pass'),
  role: 'ADMIN',
  adultConfirmed: true,
  accountPinHash: await hashSecret('1234'),
});
await Mo.Profile.create({
  userId: admin._id,
  name: 'Admin',
  avatar: 'avatar-1',
  onboarded: true,
  preferences: { categories: ['movies'], languages: ['en'] },
});
await Mo.Profile.create({
  userId: admin._id,
  name: 'Little',
  avatar: 'avatar-11',
  isKids: true,
  onboarded: true,
  preferences: { categories: ['kids'] },
});
const s = await scanLibrary(media);
await Mo.Title.updateOne(
  { libraryPath: 'web-series/E2E Show' },
  { $set: { 'seasons.0.episodes.0.introStart': 2, 'seasons.0.episodes.0.introEnd': 6 } },
);
console.log(`e2e ready: ${s.added} library titles, db ${uri.replace(/\/\/[^@]+@/, '//***@')}`);
await disconnectDb();
