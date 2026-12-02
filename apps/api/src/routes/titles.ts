import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../auth/session';
import { categoryAccessFilter, recommendFilter, titleAccessFilter } from '../db/access';
import { Category, Title } from '../db/models';
import { titleCard, titleDetail } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';

const SORTS = {
  added: { createdAt: -1 },
  popular: { popularity: -1, createdAt: -1 },
  rating: { rating: -1, popularity: -1 },
  year: { year: -1, createdAt: -1 },
  name: { name: 1 },
} as const;

export async function titleRoutes(app: FastifyInstance, { providers }: { providers: Providers }) {
  /** Titles in your catalog (library + open-licensed), filtered for this viewer. */
  app.get('/v1/titles', async (req) => {
    const auth = requireAuth(req);
    const q = parse(
      req,
      z.object({
        category: z.string().max(40).optional(),
        genre: z.string().max(40).optional(),
        language: z.string().max(10).optional(),
        kind: z.enum(['MOVIE', 'SERIES', 'SHORT', 'LIVE']).optional(),
        playable: z.enum(['true', 'false']).optional(),
        yearFrom: z.coerce.number().int().min(1880).max(2100).optional(),
        yearTo: z.coerce.number().int().min(1880).max(2100).optional(),
        ratingMin: z.coerce.number().min(0).max(10).optional(),
        sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS]).default('added'),
        page: z.coerce.number().int().min(1).max(500).default(1),
        limit: z.coerce.number().int().min(1).max(60).default(24),
      }),
      req.query,
    );
    if (q.category) {
      const visible = await Category.exists({
        slug: q.category,
        ...categoryAccessFilter(auth.viewer),
      });
      if (!visible) return { items: [], page: q.page, totalPages: 0, total: 0 };
    }
    const filter: Record<string, unknown> = { ...titleAccessFilter(auth.viewer) };
    if (q.category) filter.categories = q.category;
    if (q.genre) filter.genres = q.genre;
    if (q.language) filter.languages = q.language;
    if (q.kind) filter.kind = q.kind;
    if (q.yearFrom || q.yearTo)
      filter.year = {
        ...(q.yearFrom ? { $gte: q.yearFrom } : {}),
        ...(q.yearTo ? { $lte: q.yearTo } : {}),
      };
    if (q.ratingMin) filter.rating = { $gte: q.ratingMin };
    if (q.playable === 'true')
      filter.$or = [{ media: { $ne: null } }, { 'seasons.episodes.media': { $ne: null } }];
    const [items, total] = await Promise.all([
      Title.find(filter)
        .sort(SORTS[q.sort])
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      Title.countDocuments(filter),
    ]);
    return {
      items: items.map(titleCard),
      page: q.page,
      totalPages: Math.ceil(total / q.limit),
      total,
    };
  });

  app.get('/v1/titles/:slug', async (req) => {
    const auth = requireAuth(req);
    const { slug } = req.params as { slug: string };
    const t = await Title.findOne({ slug, ...titleAccessFilter(auth.viewer) }).lean();
    // Same 404 whether it doesn't exist or this viewer may not see it.
    if (!t) throw app.httpErrors.notFound('Title not found');
    const similar = await Title.find({
      ...recommendFilter(auth.viewer),
      _id: { $ne: t._id },
      $or: [{ genres: { $in: t.genres ?? [] } }, { categories: { $in: t.categories ?? [] } }],
    })
      .sort({ popularity: -1 })
      .limit(12)
      .lean();
    return { title: titleDetail(t), similar: similar.map(titleCard) };
  });

  /**
   * Discover (TMDB) titles for a category, for rows like "Popular in Movies". These are
   * metadata only: `inLibrary` links to your own copy when you have one.
   */
  app.get('/v1/discover', async (req) => {
    const auth = requireAuth(req);
    const q = parse(
      req,
      z.object({
        category: z.string().max(40).optional(),
        page: z.coerce.number().int().min(1).max(20).default(1),
      }),
      req.query,
    );
    if (!providers.tmdb) return { items: [], page: 1, totalPages: 0, source: null };
    const viewer = auth.viewer;
    if (q.category) {
      const cat = await Category.findOne({
        slug: q.category,
        ...categoryAccessFilter(viewer),
      }).lean();
      if (!cat || cat.requiresAdult) return { items: [], page: 1, totalPages: 0, source: 'tmdb' };
    }
    const tmdb = providers.tmdb;
    const res = await (
      viewer.isKids
        ? tmdb.getByCategory('kids', { page: q.page, kidsOnly: true })
        : q.category
          ? tmdb.getByCategory(q.category, { page: q.page })
          : tmdb.getTrending({ page: q.page, region: 'IN' })
    ).catch((err: Error) => {
      req.log.warn({ err: err.message }, 'discover failed');
      return { items: [], page: q.page, totalPages: 0 };
    });

    const ids = res.items.map((i) => i.externalIds.tmdb).filter((x): x is number => !!x);
    const owned = await Title.find(
      { 'externalIds.tmdb': { $in: ids }, ...titleAccessFilter(viewer) },
      { slug: 1, 'externalIds.tmdb': 1 },
    ).lean();
    const slugByTmdb = new Map(owned.map((o) => [o.externalIds?.tmdb, o.slug]));
    return {
      source: 'tmdb',
      page: res.page,
      totalPages: res.totalPages,
      items: res.items.map((i) => ({
        tmdbId: i.providerId,
        kind: i.kind,
        name: i.name,
        year: i.year,
        overview: i.overview,
        genres: i.genres,
        languages: i.languages,
        rating: i.rating,
        images: i.images,
        inLibrary: slugByTmdb.get(i.externalIds.tmdb) ?? null,
      })),
    };
  });
}
