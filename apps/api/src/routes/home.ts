import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireProfile } from '../auth/session';
import {
  categoryAccessFilter,
  historyAccessFilter,
  recommendFilter,
  titleAccessFilter,
} from '../db/access';
import { Category, MyList, Profile, Rating, Title, WatchProgress } from '../db/models';
import { titleCard, titleDetail } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import type { ProviderTitle } from '../providers/types';

type Card = ReturnType<typeof titleCard>;

/** A row item: a title in your catalog, or a TMDB title you don't have (discover). */
export interface RowItem {
  key: string;
  slug: string | null;
  tmdbId: string | null;
  kind: string;
  name: string;
  year: number | null;
  overview: string;
  genres: string[];
  rating: number | null;
  maturity: string | null;
  runtimeMinutes: number | null;
  seasonCount: number;
  images: { poster: string | null; backdrop: string | null; logo: string | null };
  trailer: { provider: string; ref: string } | null;
  playable: boolean;
  inLibrary: boolean;
  quality: string | null;
  progress?: {
    positionSec: number;
    durationSec: number;
    season: number | null;
    episode: number | null;
  } | null;
}

interface Row {
  id: string;
  title: string;
  style: 'landscape' | 'poster' | 'top10';
  href?: string;
  items: RowItem[];
}

const fromCard = (c: Card): RowItem => ({
  key: `t:${c.id}`,
  slug: c.slug,
  tmdbId: null,
  kind: c.kind,
  name: c.name,
  year: c.year,
  overview: c.overview,
  genres: c.genres,
  rating: c.rating,
  maturity: c.maturity,
  runtimeMinutes: c.runtimeMinutes,
  seasonCount: c.seasonCount,
  images: c.images,
  trailer: c.trailer,
  playable: c.playable,
  inLibrary: true,
  quality: c.quality,
});

const fromDiscover = (t: ProviderTitle, owned: Map<number, Card>): RowItem => {
  const mine = t.externalIds.tmdb ? owned.get(t.externalIds.tmdb) : undefined;
  if (mine) return fromCard(mine);
  return {
    key: `tmdb:${t.providerId}`,
    slug: null,
    tmdbId: t.providerId,
    kind: t.kind,
    name: t.name,
    year: t.year,
    overview: t.overview,
    genres: t.genres,
    rating: t.rating,
    maturity: null,
    runtimeMinutes: null,
    seasonCount: 0,
    images: { poster: t.images.poster, backdrop: t.images.backdrop, logo: null },
    trailer: null,
    playable: false,
    inLibrary: false,
    quality: null,
  };
};

export async function homeRoutes(app: FastifyInstance, { providers }: { providers: Providers }) {
  /** Everything the home screen needs for the current profile, in one call. */
  app.get('/v1/home', async (req) => {
    const auth = requireProfile(req);
    const viewer = auth.viewer;
    const access = titleAccessFilter(viewer);
    // Recommendation rows never include 18+, even while it's unlocked.
    const rec = recommendFilter(viewer);
    const profile = await Profile.findById(auth.profile.id).lean();
    const favSlugs: string[] = profile?.preferences?.categories ?? [];
    const categories = await Category.find(categoryAccessFilter(viewer)).sort({ order: 1 }).lean();
    const favCats = categories.filter((c) => favSlugs.includes(c.slug));
    const tmdb = providers.tmdb;
    const safe = <T>(p: Promise<T>, fallback: T) =>
      p.catch((err: Error) => {
        req.log.warn({ err: err.message }, 'home row failed');
        return fallback;
      });

    // Continue Watching (18+ only when unlocked AND the profile keeps 18+ history).
    const progress = await WatchProgress.find({
      profileId: auth.profile.id,
      ...historyAccessFilter(viewer, Boolean(profile?.adultKeepHistory)),
    })
      .sort({ updatedAt: -1 })
      .limit(80)
      .lean();
    const progressTitles = await Title.find({
      _id: { $in: progress.map((p) => p.titleId) },
      ...access,
    }).lean();
    const byId = new Map(progressTitles.map((t) => [String(t._id), t]));
    const seen = new Set<string>();
    const continueItems: RowItem[] = [];
    for (const p of progress) {
      const t = byId.get(String(p.titleId));
      if (!t || seen.has(String(t._id))) continue; // only the latest entry per title
      seen.add(String(t._id));
      if (!p.completed) {
        continueItems.push({
          ...fromCard(titleCard(t)),
          progress: {
            positionSec: p.positionSec,
            durationSec: p.durationSec,
            season: p.season ?? null,
            episode: p.episode ?? null,
          },
        });
        continue;
      }
      // Finished an episode: offer the next one.
      if (t.kind === 'SERIES') {
        const eps = (t.seasons ?? [])
          .flatMap((s) =>
            (s.episodes ?? [])
              .filter((e) => e.media)
              .map((e) => ({ season: s.number, number: e.number, runtime: e.runtimeMinutes })),
          )
          .sort((a, b) => a.season - b.season || a.number - b.number);
        const i = eps.findIndex((e) => e.season === p.season && e.number === p.episode);
        const next = i >= 0 ? eps[i + 1] : undefined;
        if (next) {
          continueItems.push({
            ...fromCard(titleCard(t)),
            progress: {
              positionSec: 0,
              durationSec: (next.runtime ?? 30) * 60,
              season: next.season,
              episode: next.number,
            },
          });
        }
      }
    }

    const myListDocs = await MyList.find({ profileId: auth.profile.id })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    const myListTitles = await Title.find({
      _id: { $in: myListDocs.map((m) => m.titleId) },
      ...access,
    }).lean();
    const listOrder = new Map(myListDocs.map((m, i) => [String(m.titleId), i]));
    myListTitles.sort((a, b) => listOrder.get(String(a._id))! - listOrder.get(String(b._id))!);

    const [newest, popular, perCategory, trending, top10, discoverRows] = await Promise.all([
      Title.find(rec).sort({ createdAt: -1 }).limit(20).lean(),
      Title.find({
        ...rec,
        $or: [{ media: { $ne: null } }, { 'seasons.episodes.media': { $ne: null } }],
      })
        .sort({ popularity: -1 })
        .limit(20)
        .lean(),
      Promise.all(
        (favCats.length ? favCats : categories.slice(0, 4)).map(async (c) => ({
          cat: c,
          items: await Title.find({ ...rec, categories: c.slug })
            .sort({ popularity: -1, createdAt: -1 })
            .limit(20)
            .lean(),
        })),
      ),
      tmdb && !viewer.isKids
        ? safe(tmdb.getTrending({ region: 'IN' }), null)
        : Promise.resolve(null),
      tmdb && !viewer.isKids
        ? safe(tmdb.getTrending({ kind: 'movie', region: 'IN' }), null)
        : Promise.resolve(null),
      tmdb
        ? Promise.all(
            (viewer.isKids
              ? [{ slug: 'kids', name: 'Kids' }]
              : (favCats.length ? favCats : categories).filter((c) => !c.requiresAdult).slice(0, 4)
            ).map(async (c) => ({
              cat: c,
              res: await safe(tmdb.getByCategory(c.slug, { kidsOnly: viewer.isKids }), null),
            })),
          )
        : Promise.resolve([]),
    ]);

    // Map TMDB results to your own copies where you have them.
    const tmdbIds = [trending, top10, ...discoverRows.map((d) => d.res)]
      .flatMap((r) => r?.items ?? [])
      .map((i) => i.externalIds.tmdb)
      .filter((x): x is number => !!x);
    const owned = new Map(
      (await Title.find({ 'externalIds.tmdb': { $in: tmdbIds }, ...access }).lean()).map((t) => [
        t.externalIds!.tmdb!,
        titleCard(t),
      ]),
    );

    // "Because you watched X": the most recent title, then others sharing its genres.
    let because: Row | null = null;
    const last = continueItems[0] ?? null;
    if (last) {
      const lastTitle = byId.get(last.key.slice(2));
      const similar = await Title.find({
        ...rec,
        _id: { $ne: lastTitle?._id },
        genres: { $in: lastTitle?.genres ?? [] },
      })
        .sort({ popularity: -1 })
        .limit(20)
        .lean();
      if (similar.length)
        because = {
          id: 'because',
          title: `Because you watched ${last.name}`,
          style: 'landscape',
          items: similar.map((t) => fromCard(titleCard(t))),
        };
    }

    const rows: Row[] = [];
    const push = (r: Row | null) => r && r.items.length && rows.push(r);
    push({
      id: 'continue',
      title: `Continue watching for ${auth.profile.name}`,
      style: 'landscape',
      items: continueItems,
    });
    push({
      id: 'my-list',
      title: 'My List',
      style: 'landscape',
      href: '/my-list',
      items: myListTitles.map((t) => fromCard(titleCard(t))),
    });
    push(
      top10
        ? {
            id: 'top10',
            title: 'Top 10 movies in India this week',
            style: 'top10',
            items: top10.items.slice(0, 10).map((t) => fromDiscover(t, owned)),
          }
        : null,
    );
    push({
      id: 'ready',
      title: 'Ready to play',
      style: 'landscape',
      items: popular.map((t) => fromCard(titleCard(t))),
    });
    push(because);
    push({
      id: 'new',
      title: 'New in your library',
      style: 'landscape',
      items: newest.map((t) => fromCard(titleCard(t))),
    });
    push(
      trending
        ? {
            id: 'trending',
            title: 'Trending now',
            style: 'poster',
            items: trending.items.map((t) => fromDiscover(t, owned)),
          }
        : null,
    );
    for (const { cat, items } of perCategory) {
      push({
        id: `lib-${cat.slug}`,
        title: `${cat.icon} ${cat.name}`,
        style: 'landscape',
        href: `/category/${cat.slug}`,
        items: items.map((t) => fromCard(titleCard(t))),
      });
    }
    for (const { cat, res } of discoverRows) {
      push(
        res
          ? {
              id: `discover-${cat.slug}`,
              title: `Popular in ${cat.name}`,
              style: 'poster',
              href: `/category/${cat.slug}`,
              items: res.items.map((t) => fromDiscover(t, owned)),
            }
          : null,
      );
    }

    // Hero: a playable title with artwork, else the top trending one.
    const heroPool = [...popular, ...newest].filter((t) => t.images?.backdrop);
    const featured =
      heroPool.find((t) => t.featured) ??
      heroPool[Math.floor(Date.now() / 3_600_000) % Math.max(heroPool.length, 1)];
    const hero = featured
      ? fromCard(titleCard(featured))
      : (trending?.items.find((t) => t.images.backdrop) &&
          fromDiscover(
            trending.items.find((t) => t.images.backdrop)!,
            owned,
          )) ||
        null;

    return {
      hero,
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        icon: c.icon,
        gradient: c.gradient,
        description: c.description,
        requiresAdult: Boolean(c.requiresAdult),
      })),
      rows,
    };
  });

  /** Category page: hero + library titles + TMDB discover, all filtered for this viewer. */
  app.get('/v1/categories/:slug/page', async (req) => {
    const auth = requireProfile(req);
    const { slug } = req.params as { slug: string };
    const cat = await Category.findOne({ slug, ...categoryAccessFilter(auth.viewer) }).lean();
    if (!cat) throw app.httpErrors.notFound('Category not found');
    const access = titleAccessFilter(auth.viewer);
    const lib = await Title.find({ ...access, categories: slug })
      .sort({ popularity: -1 })
      .limit(60)
      .lean();
    const genres = [...new Set(lib.flatMap((t) => t.genres ?? []))].sort();
    const languages = [...new Set(lib.flatMap((t) => t.languages ?? []))].sort();
    const heroTitle = lib.find((t) => t.images?.backdrop && (t.media || t.seasons?.length));
    return {
      category: {
        slug: cat.slug,
        name: cat.name,
        icon: cat.icon,
        gradient: cat.gradient,
        description: cat.description,
        requiresAdult: Boolean(cat.requiresAdult),
      },
      hero: heroTitle ? fromCard(titleCard(heroTitle)) : null,
      facets: { genres, languages },
      total: lib.length,
    };
  });

  // ---- My List & likes ---------------------------------------------------------------

  const titleParam = async (
    req: { params: unknown },
    viewer: Parameters<typeof titleAccessFilter>[0],
  ) => {
    const { titleId } = req.params as { titleId: string };
    if (!Types.ObjectId.isValid(titleId)) throw app.httpErrors.notFound('Title not found');
    const t = await Title.findOne(
      { _id: titleId, ...titleAccessFilter(viewer) },
      { maturity: 1 },
    ).lean();
    if (!t) throw app.httpErrors.notFound('Title not found');
    return t;
  };

  /** Ids in My List and this profile's likes, so every card can show its state. */
  app.get('/v1/me/lists', async (req) => {
    const auth = requireProfile(req);
    const [list, ratings] = await Promise.all([
      MyList.find({ profileId: auth.profile.id }, { titleId: 1 }).lean(),
      Rating.find({ profileId: auth.profile.id }, { titleId: 1, value: 1 }).lean(),
    ]);
    return {
      myList: list.map((l) => String(l.titleId)),
      ratings: Object.fromEntries(ratings.map((r) => [String(r.titleId), r.value])),
    };
  });

  app.get('/v1/my-list', async (req) => {
    const auth = requireProfile(req);
    const docs = await MyList.find({ profileId: auth.profile.id }).sort({ createdAt: -1 }).lean();
    const titles = await Title.find({
      _id: { $in: docs.map((d) => d.titleId) },
      ...titleAccessFilter(auth.viewer),
    }).lean();
    const order = new Map(docs.map((d, i) => [String(d.titleId), i]));
    titles.sort((a, b) => order.get(String(a._id))! - order.get(String(b._id))!);
    return { items: titles.map((t) => fromCard(titleCard(t))) };
  });

  app.put('/v1/my-list/:titleId', async (req) => {
    const auth = requireProfile(req);
    const t = await titleParam(req, auth.viewer);
    await MyList.updateOne(
      { profileId: auth.profile.id, titleId: t._id },
      { $setOnInsert: { maturity: t.maturity } },
      { upsert: true },
    );
    return { ok: true };
  });

  app.delete('/v1/my-list/:titleId', async (req) => {
    const auth = requireProfile(req);
    const { titleId } = req.params as { titleId: string };
    if (Types.ObjectId.isValid(titleId))
      await MyList.deleteOne({ profileId: auth.profile.id, titleId });
    return { ok: true };
  });

  /** Thumbs: -1 not for me, 1 like, 2 love, 0 clears. */
  app.put('/v1/ratings/:titleId', async (req) => {
    const auth = requireProfile(req);
    const t = await titleParam(req, auth.viewer);
    const { value } = parse(
      req,
      z.object({ value: z.union([z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]) }),
      req.body,
    );
    if (value === 0) await Rating.deleteOne({ profileId: auth.profile.id, titleId: t._id });
    else
      await Rating.updateOne(
        { profileId: auth.profile.id, titleId: t._id },
        { value },
        { upsert: true },
      );
    return { ok: true };
  });

  /** Details for a TMDB title you don't have (opened from a discover row). */
  app.get('/v1/discover/details/:id', async (req) => {
    const auth = requireProfile(req);
    const { id } = req.params as { id: string };
    if (!/^(movie|tv):\d+$/.test(id)) throw app.httpErrors.notFound();
    if (!providers.tmdb) throw app.httpErrors.notFound();
    const owned = await Title.findOne({
      'externalIds.tmdb': Number(id.split(':')[1]),
      ...titleAccessFilter(auth.viewer),
    }).lean();
    if (owned) return { inLibrary: owned.slug, title: titleDetail(owned) };
    const d = await providers.tmdb.getDetails(id).catch(() => null);
    if (!d) throw app.httpErrors.notFound();
    // Kids profiles only get details for kids-certified titles.
    if (
      auth.viewer.isKids &&
      !['G', 'U', 'TV-Y', 'TV-Y7', 'TV-G'].includes((d.certification ?? '').toUpperCase())
    ) {
      throw app.httpErrors.notFound();
    }
    return {
      inLibrary: null,
      title: {
        tmdbId: id,
        kind: d.kind,
        name: d.name,
        originalName: d.originalName ?? null,
        tagline: d.tagline ?? null,
        overview: d.overview,
        year: d.year,
        runtimeMinutes: d.runtimeMinutes ?? null,
        genres: d.genres,
        languages: d.languages,
        rating: d.rating,
        certification: d.certification ?? null,
        images: d.images,
        trailer: d.trailer ?? null,
        cast: d.cast,
        seasons: d.seasons,
      },
    };
  });
}
