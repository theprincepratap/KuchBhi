import type { MaturityRating } from '@kuchbhi/types';
import { ProviderStatus, Title } from '../db/models';
import type { Providers } from '../providers';
import type { ProviderDetails, ProviderTitle } from '../providers/types';
import { bestMatch, maturityFromCertification } from './match';

/** The fields enrichment reads from a stored title. */
export interface TitleLean {
  _id: unknown;
  kind: string;
  name: string;
  year?: number | null;
  maturity: string;
  categories?: string[];
  libraryPath?: string | null;
  overview?: string;
  genres?: string[];
  languages?: string[];
  rating?: number | null;
  runtimeMinutes?: number | null;
  images?: Record<string, unknown>;
  externalIds?: { imdb?: string | null; tmdb?: number | null };
  seasons?: {
    number: number;
    name?: string | null;
    posterUrl?: string | null;
    episodes: Record<string, unknown>[];
  }[];
}

export interface EnrichResult {
  matched: number;
  unmatched: number;
  failed: number;
  skipped: number;
}

const RETRY_UNMATCHED_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/** Record provider health for the admin page. */
export async function track<T>(
  providerId: string,
  name: string,
  license: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const out = await fn();
    await ProviderStatus.updateOne(
      { providerId },
      {
        $set: { name, license, lastSyncAt: new Date(), lastSuccessAt: new Date(), lastError: null },
        $inc: { itemsSynced: 1 },
      },
      { upsert: true },
    );
    return out;
  } catch (err) {
    await ProviderStatus.updateOne(
      { providerId },
      {
        $set: {
          name,
          license,
          lastSyncAt: new Date(),
          lastError: (err as Error).message.slice(0, 300),
        },
      },
      { upsert: true },
    );
    throw err;
  }
}

/** Titles that still need metadata: new ones, and unmatched ones due for a retry. */
export function pendingFilter() {
  return {
    missing: { $ne: true },
    maturity: { $ne: 'ADULT_18_PLUS' as const }, // never sent to outside services
    $or: [
      { 'metadata.status': 'PENDING' as const },
      { 'metadata.status': { $exists: false } },
      {
        'metadata.status': 'UNMATCHED' as const,
        'metadata.attempts': { $lt: MAX_ATTEMPTS },
        'metadata.lastAttemptAt': { $lt: new Date(Date.now() - RETRY_UNMATCHED_AFTER_MS) },
      },
    ],
  };
}

export async function enrichPending(
  p: Providers,
  limit = 40,
  log: (m: string) => void = () => undefined,
): Promise<EnrichResult> {
  const titles = await Title.find(pendingFilter()).sort({ createdAt: 1 }).limit(limit).lean();
  const result: EnrichResult = { matched: 0, unmatched: 0, failed: 0, skipped: 0 };
  // Small concurrency: friendly to free API tiers.
  const queue = [...titles];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        try {
          const outcome = await enrichTitle(p, t as unknown as TitleLean);
          result[outcome]++;
          if (outcome === 'matched') log(`matched "${t.name}"`);
        } catch (err) {
          result.failed++;
          await Title.updateOne(
            { _id: t._id },
            {
              $set: {
                'metadata.lastAttemptAt': new Date(),
                'metadata.error': (err as Error).message.slice(0, 300),
              },
              $inc: { 'metadata.attempts': 1 },
            },
          );
        }
      }
    }),
  );
  return result;
}

export async function enrichTitle(
  p: Providers,
  t: TitleLean,
  forced?: { provider: 'tmdb' | 'anilist'; id: string },
): Promise<'matched' | 'unmatched' | 'skipped'> {
  if (t.maturity === 'ADULT_18_PLUS') return 'skipped';
  const kind = t.kind === 'SERIES' ? 'tv' : 'movie';
  const want = { name: t.name, year: t.year ?? null };
  const isAnime = (t.categories ?? []).includes('anime');

  let details: ProviderDetails | null = null;
  let provider: 'tmdb' | 'anilist' | null = null;
  let score = 1;

  if (forced) {
    provider = forced.provider;
    details =
      forced.provider === 'anilist'
        ? await track('anilist', 'AniList', 'METADATA_ONLY', () => p.anilist.getDetails(forced.id))
        : p.tmdb
          ? await track('tmdb', 'TMDB', 'METADATA_ONLY', () => p.tmdb!.getDetails(forced.id))
          : null;
  } else {
    if (isAnime) {
      const res = await track('anilist', 'AniList', 'METADATA_ONLY', () =>
        p.anilist.search(want.name, { kind }),
      );
      const m = bestMatch(want, res.items);
      if (m) {
        details = await track('anilist', 'AniList', 'METADATA_ONLY', () =>
          p.anilist.getDetails(m.item.providerId),
        );
        provider = 'anilist';
        score = m.score;
      }
    }
    if (!details && p.tmdb) {
      const tmdb = p.tmdb;
      const search = (year?: number) =>
        track('tmdb', 'TMDB', 'METADATA_ONLY', () =>
          tmdb.search(want.name, { kind, ...(year ? { year } : {}) }),
        );
      let candidates: ProviderTitle[] = (await search(want.year ?? undefined)).items;
      // Year in the file name can be off by one (festival vs release year): widen if needed.
      if (want.year && !bestMatch(want, candidates)) candidates = (await search()).items;
      const m = bestMatch(want, candidates);
      if (m) {
        details = await track('tmdb', 'TMDB', 'METADATA_ONLY', () =>
          tmdb.getDetails(m.item.providerId),
        );
        provider = 'tmdb';
        score = m.score;
      }
    }
  }

  if (!details || !provider) {
    await Title.updateOne(
      { _id: t._id },
      {
        $set: {
          'metadata.status': 'UNMATCHED',
          'metadata.lastAttemptAt': new Date(),
          'metadata.error': null,
        },
        $inc: { 'metadata.attempts': 1 },
      },
    );
    return 'unmatched';
  }

  const set: Record<string, unknown> = {
    overview: details.overview || t.overview || '',
    genres: details.genres.length ? details.genres : t.genres,
    rating: details.rating ?? t.rating ?? null,
    images: { ...(t.images ?? {}), ...stripNulls(details.images) },
    cast: details.cast,
    popularity: details.popularity ?? 0,
    lastSyncedAt: new Date(),
    'metadata.status': forced ? 'MANUAL' : 'MATCHED',
    'metadata.provider': provider,
    'metadata.matchScore': score,
    'metadata.lastAttemptAt': new Date(),
    'metadata.error': null,
  };
  // Library items take the provider's proper name; seeded titles keep theirs.
  if (t.libraryPath) set.name = details.name || t.name;
  if (details.originalName && details.originalName !== details.name)
    set.originalName = details.originalName;
  if (details.tagline) set.tagline = details.tagline;
  if (!t.year && details.year) set.year = details.year;
  if (details.runtimeMinutes && !t.runtimeMinutes) set.runtimeMinutes = details.runtimeMinutes;
  if (details.trailer) set.trailer = details.trailer;
  set.languages = [...new Set([...(t.languages ?? []), ...details.languages])];
  for (const [k, v] of Object.entries(details.externalIds))
    if (v !== undefined) set[`externalIds.${k}`] = v;

  // Maturity: folders (kids/, adult/) and hand-set seed values win; otherwise use the certification.
  const fixed = t.maturity === 'KIDS' || !t.libraryPath;
  let certification = details.certification ?? null;

  // OMDb ratings + its certification as a fallback.
  const imdb = details.externalIds.imdb ?? t.externalIds?.imdb ?? undefined;
  if (imdb && p.omdb) {
    const omdb = p.omdb;
    const r = await track('omdb', 'OMDb', 'METADATA_ONLY', () => omdb.ratings(imdb)).catch(
      () => null,
    );
    if (r) {
      set.ratings = {
        imdb: r.imdb,
        imdbVotes: r.imdbVotes,
        rottenTomatoes: r.rottenTomatoes,
        metacritic: r.metacritic,
        awards: r.awards,
        certification: certification ?? r.rated,
      };
      certification ??= r.rated;
    }
  }
  if (!fixed)
    set.maturity = (maturityFromCertification(certification) ?? 'ADULT_GENERAL') as MaturityRating;

  // Series: season posters and episode names/overviews/stills from TMDB.
  if (t.kind === 'SERIES' && t.seasons?.length) {
    const posterBySeason = new Map(details.seasons.map((s) => [s.number, s.posterUrl]));
    const seasons = [];
    for (const s of t.seasons) {
      let eps = s.episodes;
      if (provider === 'tmdb' && p.tmdb && s.number > 0) {
        const tmdb = p.tmdb;
        const remote = await track('tmdb', 'TMDB', 'METADATA_ONLY', () =>
          tmdb.getEpisodes(`tv:${details!.externalIds.tmdb}`, s.number),
        ).catch(() => []);
        const byNum = new Map(remote.map((e) => [e.number, e]));
        eps = s.episodes.map((e) => {
          const r = byNum.get(e.number as number);
          return r
            ? {
                ...e,
                name: r.name || e.name,
                overview: r.overview || e.overview,
                stillUrl: r.stillUrl ?? e.stillUrl,
                airDate: r.airDate ?? e.airDate,
                runtimeMinutes: e.runtimeMinutes ?? r.runtimeMinutes,
              }
            : e;
        });
      }
      seasons.push({ ...s, posterUrl: posterBySeason.get(s.number) ?? s.posterUrl, episodes: eps });
    }
    set.seasons = seasons;
  }

  try {
    await Title.updateOne({ _id: t._id }, { $set: set });
  } catch (err) {
    // Another title already has this TMDB id (e.g. the same film in two folders): keep the
    // first match, mark this one so it isn't retried forever.
    if ((err as { code?: number }).code === 11000) {
      delete set['externalIds.tmdb'];
      set['metadata.error'] = 'Same TMDB title as another library item';
      await Title.updateOne({ _id: t._id }, { $set: set });
    } else throw err;
  }
  return 'matched';
}

/**
 * Give seeded public-domain / Creative Commons titles a playable Internet Archive file.
 * Only titles we've marked as open (by attribution) are looked up.
 */
export async function attachOpenMedia(
  p: Providers,
  log: (m: string) => void = () => undefined,
): Promise<{ attached: number; notFound: number }> {
  const titles = await Title.find({
    media: null,
    libraryPath: { $exists: false },
    kind: { $in: ['MOVIE', 'SHORT'] },
    attribution: /public domain|CC BY/i,
    'externalIds.archive': { $exists: false },
  })
    .limit(20)
    .lean();
  let attached = 0;
  let notFound = 0;
  for (const t of titles) {
    const found = await track('internet-archive', 'Internet Archive', 'PUBLIC_DOMAIN', () =>
      p.archive.findFilm(t.name, t.year ?? null, t.runtimeMinutes),
    ).catch(() => null);
    if (!found) {
      notFound++;
      continue;
    }
    await Title.updateOne(
      { _id: t._id },
      {
        $set: {
          media: {
            provider: found.provider,
            ref: found.ref,
            license: found.license,
            container: 'mp4',
            durationSec: found.durationSec,
            height: found.height,
            sizeBytes: found.sizeBytes,
          },
          'externalIds.archive': found.identifier,
        },
      },
    );
    attached++;
    log(`attached archive.org/${found.identifier} to "${t.name}"`);
  }
  return { attached, notFound };
}

function stripNulls<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== null && v !== undefined),
  ) as Partial<T>;
}
