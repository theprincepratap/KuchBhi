import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireAdmin } from '../auth/session';
import { titleAccessFilter } from '../db/access';
import {
  AuditLog,
  Category,
  Profile,
  ProviderStatus,
  Report,
  Title,
  User,
  WatchProgress,
  WatchStat,
} from '../db/models';
import { audit } from '../lib/audit';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import { searchIndex } from '../search';
import type { SyncService } from '../sync/service';

const day = (offset: number) =>
  new Date(Date.now() - offset * 86_400_000).toLocaleDateString('en-CA');

export async function adminRoutes(
  app: FastifyInstance,
  { providers, sync }: { providers: Providers; sync: SyncService },
) {
  /** Dashboard numbers. Watch time comes from WatchStat (seconds per profile/title/day). */
  app.get('/v1/admin/overview', async (req) => {
    const auth = requireAdmin(req);
    const since30 = day(29);
    const since7 = day(6);
    const [titles, playable, users, profiles, openReports, stats30, providersStatus] =
      await Promise.all([
        Title.countDocuments({ missing: { $ne: true } }),
        Title.countDocuments({
          missing: { $ne: true },
          $or: [{ media: { $ne: null } }, { 'seasons.episodes.media': { $ne: null } }],
        }),
        User.countDocuments({ disabled: { $ne: true } }),
        Profile.countDocuments(),
        Report.countDocuments({ status: 'OPEN' }),
        WatchStat.find({ day: { $gte: since30 } }).lean(),
        ProviderStatus.find().lean(),
      ]);
    const perDay = new Map<string, number>();
    for (let i = 13; i >= 0; i--) perDay.set(day(i), 0);
    const perTitle = new Map<string, number>();
    const active7 = new Set<string>();
    let total30 = 0;
    let total7 = 0;
    for (const s of stats30) {
      total30 += s.seconds;
      if (s.day >= since7) {
        total7 += s.seconds;
        active7.add(String(s.profileId));
      }
      if (perDay.has(s.day)) perDay.set(s.day, perDay.get(s.day)! + s.seconds);
      perTitle.set(String(s.titleId), (perTitle.get(String(s.titleId)) ?? 0) + s.seconds);
    }
    // Top titles respect the admin's own access (no 18+ names unless unlocked).
    const topIds = [...perTitle.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([id]) => id);
    const topDocs = await Title.find(
      { _id: { $in: topIds }, ...titleAccessFilter(auth.viewer) },
      { name: 1, slug: 1, images: 1 },
    ).lean();
    const top = topDocs
      .map((t) => ({
        slug: t.slug,
        name: t.name,
        poster: t.images?.poster ?? null,
        hours: +(perTitle.get(String(t._id))! / 3600).toFixed(1),
      }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 8);
    return {
      counts: { titles, playable, users, profiles, openReports, activeProfiles7d: active7.size },
      hours: { last7: +(total7 / 3600).toFixed(1), last30: +(total30 / 3600).toFixed(1) },
      daily: [...perDay.entries()].map(([d, s]) => ({ day: d, hours: +(s / 3600).toFixed(2) })),
      top,
      providers: providersStatus.map((p) => ({
        id: p.providerId,
        name: p.name,
        healthy: !p.lastError,
        lastError: p.lastError ?? null,
        lastSyncAt: p.lastSyncAt ?? null,
      })),
      library: {
        running: sync.running,
        last: sync.last
          ? {
              startedAt: sync.last.startedAt,
              ok: sync.last.ok,
              scan: sync.last.scan ?? null,
              enrich: sync.last.enrich ?? null,
            }
          : null,
        mediaRoot: providers.library?.root ?? null,
      },
    };
  });

  // ---- titles ---------------------------------------------------------------------------

  app.get('/v1/admin/titles', async (req) => {
    const auth = requireAdmin(req);
    const q = parse(
      req,
      z.object({
        q: z.string().trim().max(100).default(''),
        status: z.enum(['UNMATCHED', 'HIDDEN', 'MISSING', 'FEATURED']).optional(),
      }),
      req.query,
    );
    const filter: Record<string, unknown> = { maturity: titleAccessFilter(auth.viewer).maturity };
    if (q.q) filter.name = { $regex: q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (q.status === 'UNMATCHED') filter['metadata.status'] = 'UNMATCHED';
    if (q.status === 'HIDDEN') filter.hidden = true;
    if (q.status === 'MISSING') filter.missing = true;
    if (q.status === 'FEATURED') filter.featured = true;
    const items = await Title.find(filter).sort({ updatedAt: -1 }).limit(60).lean();
    return {
      items: items.map((t) => ({
        id: String(t._id),
        slug: t.slug,
        name: t.name,
        year: t.year ?? null,
        kind: t.kind,
        maturity: t.maturity,
        categories: t.categories ?? [],
        poster: t.images?.poster ?? null,
        hidden: Boolean(t.hidden),
        featured: Boolean(t.featured),
        missing: Boolean(t.missing),
        path: t.libraryPath ?? null,
        metadata: {
          status: t.metadata?.status ?? 'PENDING',
          provider: t.metadata?.provider ?? null,
          error: t.metadata?.error ?? null,
        },
        tmdbId: t.externalIds?.tmdb ?? null,
      })),
    };
  });

  /** Hide (takedown), feature on the home hero, or correct rating / categories. */
  app.patch('/v1/admin/titles/:id', async (req) => {
    const auth = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound();
    const body = parse(
      req,
      z.object({
        hidden: z.boolean().optional(),
        featured: z.boolean().optional(),
        maturity: z.enum(['KIDS', 'TEEN', 'ADULT_GENERAL', 'ADULT_18_PLUS']).optional(),
        categories: z
          .array(z.string().regex(/^[a-z0-9-]+$/))
          .max(10)
          .optional(),
      }),
      req.body,
    );
    const res = await Title.updateOne({ _id: id }, body);
    if (!res.matchedCount) throw app.httpErrors.notFound();
    // A changed rating must also apply to stored history/list rows (they carry a copy).
    if (body.maturity) {
      const { MyList } = await import('../db/models');
      await Promise.all([
        WatchProgress.updateMany({ titleId: id }, { maturity: body.maturity }),
        MyList.updateMany({ titleId: id }, { maturity: body.maturity }),
      ]);
    }
    searchIndex.invalidate();
    await audit(auth.user.id, 'title.update', id, body);
    return { ok: true };
  });

  /** Candidates for a manual match. */
  app.get('/v1/admin/match-search', async (req) => {
    requireAdmin(req);
    const q = parse(
      req,
      z.object({
        provider: z.enum(['tmdb', 'anilist']),
        q: z.string().trim().min(1).max(100),
        kind: z.enum(['movie', 'tv']).optional(),
      }),
      req.query,
    );
    const res =
      q.provider === 'tmdb'
        ? providers.tmdb
          ? await providers.tmdb.search(q.q, { kind: q.kind })
          : { items: [] }
        : await providers.anilist.search(q.q, { kind: q.kind });
    return {
      items: res.items.slice(0, 12).map((i) => ({
        id: i.providerId,
        name: i.name,
        year: i.year,
        kind: i.kind,
        poster: i.images.poster,
        overview: i.overview.slice(0, 160),
      })),
    };
  });

  // ---- reports ----------------------------------------------------------------------------

  app.get('/v1/admin/reports', async (req) => {
    const auth = requireAdmin(req);
    const { status } = parse(
      req,
      z.object({ status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).default('OPEN') }),
      req.query,
    );
    const reports = await Report.find({ status }).sort({ createdAt: -1 }).limit(100).lean();
    const titles = await Title.find(
      { _id: { $in: reports.map((r) => r.titleId) } },
      { name: 1, slug: 1, maturity: 1, hidden: 1 },
    ).lean();
    const profiles = await Profile.find(
      { _id: { $in: reports.map((r) => r.profileId) } },
      { name: 1 },
    ).lean();
    const tById = new Map(titles.map((t) => [String(t._id), t]));
    const pById = new Map(profiles.map((p) => [String(p._id), p.name]));
    const allowed = new Set(titleAccessFilter(auth.viewer).maturity.$in as string[]);
    return {
      reports: reports.map((r) => {
        const t = tById.get(String(r.titleId));
        const visible = t && allowed.has(t.maturity);
        return {
          id: String(r._id),
          reason: r.reason,
          note: r.note ?? null,
          status: r.status,
          createdAt: r.createdAt,
          by: pById.get(String(r.profileId)) ?? 'Deleted profile',
          title: t
            ? {
                id: String(t._id),
                slug: t.slug,
                name: visible ? t.name : '18+ title (unlock to view)',
                hidden: Boolean(t.hidden),
                maturity: t.maturity,
              }
            : null,
        };
      }),
    };
  });

  app.patch('/v1/admin/reports/:id', async (req) => {
    const auth = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound();
    const { status } = parse(
      req,
      z.object({ status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']) }),
      req.body,
    );
    await Report.updateOne({ _id: id }, { status });
    await audit(auth.user.id, 'report.update', id, { status });
    return { ok: true };
  });

  // ---- categories (data-driven home screen) ---------------------------------------------

  const categoryBody = z.object({
    name: z.string().trim().min(1).max(40),
    description: z.string().trim().max(120).nullable().optional(),
    icon: z.string().trim().min(1).max(8),
    gradient: z.tuple([z.string().regex(/^#[0-9a-f]{6}$/i), z.string().regex(/^#[0-9a-f]{6}$/i)]),
    visible: z.boolean().optional(),
    kidsSafe: z.boolean().optional(),
    libraryFolders: z
      .array(z.string().regex(/^[a-z0-9-]+$/))
      .max(5)
      .optional(),
  });

  app.get('/v1/admin/categories', async (req) => {
    requireAdmin(req);
    const cats = await Category.find().sort({ order: 1 }).lean();
    const counts = await Title.aggregate<{ _id: string; n: number }>([
      { $unwind: '$categories' },
      { $group: { _id: '$categories', n: { $sum: 1 } } },
    ]);
    const n = new Map(counts.map((c) => [c._id, c.n]));
    return {
      categories: cats.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        icon: c.icon,
        gradient: c.gradient,
        order: c.order,
        visible: Boolean(c.visible),
        kidsSafe: Boolean(c.kidsSafe),
        requiresAdult: Boolean(c.requiresAdult),
        libraryFolders: c.libraryFolders ?? [],
        titles: n.get(c.slug) ?? 0,
      })),
    };
  });

  app.post('/v1/admin/categories', async (req, reply) => {
    const auth = requireAdmin(req);
    const body = parse(
      req,
      categoryBody.extend({ slug: z.string().regex(/^[a-z0-9-]{2,30}$/) }),
      req.body,
    );
    if (await Category.exists({ slug: body.slug }))
      throw app.httpErrors.conflict('A category with that slug exists');
    const last = await Category.findOne().sort({ order: -1 }).lean();
    await Category.create({
      ...body,
      order: (last?.order ?? 0) + 1,
      maxMaturity: body.kidsSafe ? 'KIDS' : 'ADULT_GENERAL',
      libraryFolders: body.libraryFolders ?? [body.slug],
    });
    await audit(auth.user.id, 'category.create', body.slug);
    return reply.code(201).send({ ok: true });
  });

  app.patch('/v1/admin/categories/:slug', async (req) => {
    const auth = requireAdmin(req);
    const { slug } = req.params as { slug: string };
    const body = parse(req, categoryBody.partial(), req.body);
    const cat = await Category.findOne({ slug }).lean();
    if (!cat) throw app.httpErrors.notFound();
    // The 18+ category's safety flags can't be edited from here.
    if (cat.requiresAdult) delete body.kidsSafe;
    await Category.updateOne({ slug }, body);
    await audit(auth.user.id, 'category.update', slug, body);
    return { ok: true };
  });

  app.post('/v1/admin/categories/reorder', async (req) => {
    const auth = requireAdmin(req);
    const { slugs } = parse(
      req,
      z.object({ slugs: z.array(z.string()).min(1).max(100) }),
      req.body,
    );
    await Category.bulkWrite(
      slugs.map((slug, i) => ({ updateOne: { filter: { slug }, update: { order: i + 1 } } })),
    );
    await audit(auth.user.id, 'category.reorder');
    return { ok: true };
  });

  app.delete('/v1/admin/categories/:slug', async (req) => {
    const auth = requireAdmin(req);
    const { slug } = req.params as { slug: string };
    const cat = await Category.findOne({ slug }).lean();
    if (!cat) throw app.httpErrors.notFound();
    if (cat.requiresAdult)
      throw app.httpErrors.badRequest('The 18+ category can be hidden but not deleted');
    if (await Title.exists({ categories: slug }))
      throw app.httpErrors.badRequest(
        'Move or remove its titles first, or hide the category instead',
      );
    await Category.deleteOne({ slug });
    await audit(auth.user.id, 'category.delete', slug);
    return { ok: true };
  });

  // ---- audit log ----------------------------------------------------------------------------

  app.get('/v1/admin/audit', async (req) => {
    requireAdmin(req);
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    const users = await User.find(
      { _id: { $in: logs.map((l) => l.actorId).filter(Boolean) } },
      { name: 1 },
    ).lean();
    const names = new Map(users.map((u) => [String(u._id), u.name]));
    return {
      logs: logs.map((l) => ({
        id: String(l._id),
        at: l.createdAt,
        actor: l.actorId ? (names.get(String(l.actorId)) ?? 'Unknown') : 'System',
        action: l.action,
        target: l.target ?? null,
      })),
    };
  });
}
