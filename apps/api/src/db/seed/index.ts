/**
 * Idempotent seed: upserts reference data and sample titles, and syncs indexes.
 *   pnpm --filter @kuchbhi/api db:seed
 */
import { loadEnv } from '../../config/env';
import { connectDb, disconnectDb } from '../connection';
import * as M from '../models';
import { categories, genres, languages, sampleTitles } from './data';

const env = loadEnv();
await connectDb(env.MONGODB_URI);

const models = [
  M.User,
  M.Profile,
  M.Invite,
  M.Session,
  M.Category,
  M.Genre,
  M.Language,
  M.Title,
  M.LiveEvent,
  M.WatchProgress,
  M.MyList,
  M.Rating,
  M.Notification,
  M.ProviderStatus,
  M.Report,
  M.AuditLog,
];
for (const m of models) await m.syncIndexes();
console.log(`indexes synced for ${models.length} collections`);

const upsert = <T extends Record<string, unknown>>(key: keyof T, docs: T[]) =>
  docs.map((d) => ({
    updateOne: { filter: { [key]: d[key] }, update: { $set: d }, upsert: true },
  }));

const cat = await M.Category.bulkWrite(
  upsert(
    'slug',
    categories.map((c, i) => ({ ...c, order: i + 1 })),
  ),
);
const gen = await M.Genre.bulkWrite(upsert('slug', genres));
const lang = await M.Language.bulkWrite(upsert('code', languages));
const tit = await M.Title.bulkWrite(
  upsert(
    'slug',
    sampleTitles.map((t) => ({ ...t, popularity: 0 })),
  ),
);

const line = (
  name: string,
  r: { upsertedCount: number; modifiedCount: number; matchedCount: number },
) =>
  console.log(
    `${name.padEnd(11)} ${r.upsertedCount} new, ${r.modifiedCount} updated, ${r.matchedCount} total existing`,
  );
line('categories', cat);
line('genres', gen);
line('languages', lang);
line('titles', tit);

await disconnectDb();
