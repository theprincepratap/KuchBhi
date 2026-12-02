import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireProfile } from '../auth/session';
import { Profile, Title } from '../db/models';
import { titleCard } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import { searchIndex } from '../search';

const MAX_RECENT = 10;

export async function searchRoutes(app: FastifyInstance, { providers }: { providers: Providers }) {
  /** Full search: your titles (typo-tolerant), matching people, and TMDB titles you don't have. */
  app.get(
    '/v1/search',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req) => {
      const auth = requireProfile(req);
      const q = parse(
        req,
        z.object({
          q: z.string().trim().max(100).default(''),
          kind: z.enum(['MOVIE', 'SERIES', 'SHORT']).optional(),
          genre: z.string().max(40).optional(),
          language: z.string().max(10).optional(),
          discover: z.enum(['true', 'false']).default('true'),
        }),
        req.query,
      );
      if (!q.q) return { query: '', titles: [], people: [], discover: [] };
      const res = await searchIndex.search(q.q, auth.viewer, {
        kind: q.kind,
        genre: q.genre,
        language: q.language,
      });
      const titles = res.titles.map(titleCard);

      // TMDB: only for grown-up profiles, never while filters narrow to your own library.
      let discover: unknown[] = [];
      if (
        q.discover === 'true' &&
        providers.tmdb &&
        !auth.viewer.isKids &&
        !q.genre &&
        !q.language &&
        q.q.length >= 2
      ) {
        const kind = q.kind === 'MOVIE' ? 'movie' : q.kind === 'SERIES' ? 'tv' : undefined;
        const found = await providers.tmdb.search(q.q, { kind }).catch(() => null);
        const ownedIds = new Set(titles.map((t) => t.id));
        const tmdbIds = (found?.items ?? [])
          .map((i) => i.externalIds.tmdb)
          .filter((x): x is number => !!x);
        const owned = await Title.find(
          { 'externalIds.tmdb': { $in: tmdbIds } },
          { _id: 1, 'externalIds.tmdb': 1 },
        ).lean();
        const ownedTmdb = new Set(
          owned.filter((o) => ownedIds.has(String(o._id))).map((o) => o.externalIds?.tmdb),
        );
        discover = (found?.items ?? [])
          .filter((i) => i.images.poster && !ownedTmdb.has(i.externalIds.tmdb))
          .slice(0, 12)
          .map((i) => ({
            tmdbId: i.providerId,
            kind: i.kind,
            name: i.name,
            year: i.year,
            overview: i.overview,
            genres: i.genres,
            rating: i.rating,
            images: i.images,
          }));
      }
      return { query: q.q, titles, people: res.people, discover };
    },
  );

  /** As-you-type suggestions (fast, library only). */
  app.get(
    '/v1/search/suggest',
    { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } },
    async (req) => {
      const auth = requireProfile(req);
      const { q } = parse(req, z.object({ q: z.string().trim().max(100).default('') }), req.query);
      if (!q) return { suggestions: [] };
      const res = await searchIndex.search(q, auth.viewer, { limit: 6 });
      return {
        suggestions: [
          ...res.titles.map((t) => ({
            type: 'title' as const,
            slug: t.slug,
            name: t.name,
            year: t.year ?? null,
            kind: t.kind,
            poster: t.images?.poster ?? null,
          })),
          ...res.people
            .slice(0, 2)
            .map((p) => ({ type: 'person' as const, name: p.name, count: p.count })),
        ],
      };
    },
  );

  app.get('/v1/search/recent', async (req) => {
    const auth = requireProfile(req);
    const p = await Profile.findById(auth.profile.id, { recentSearches: 1 }).lean();
    return { recent: p?.recentSearches ?? [] };
  });

  app.post('/v1/search/recent', async (req) => {
    const auth = requireProfile(req);
    const { q } = parse(req, z.object({ q: z.string().trim().min(1).max(100) }), req.body);
    // Searches made while the 18+ section is unlocked are never remembered.
    if (auth.viewer.adultUnlocked) return { saved: false };
    const p = await Profile.findById(auth.profile.id, { recentSearches: 1 }).lean();
    const next = [
      q,
      ...(p?.recentSearches ?? []).filter((x) => x.toLowerCase() !== q.toLowerCase()),
    ].slice(0, MAX_RECENT);
    await Profile.updateOne({ _id: auth.profile.id }, { recentSearches: next });
    return { saved: true };
  });

  app.delete('/v1/search/recent', async (req) => {
    const auth = requireProfile(req);
    await Profile.updateOne({ _id: auth.profile.id }, { recentSearches: [] });
    return { ok: true };
  });
}
