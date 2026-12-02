import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireAdmin } from '../auth/session';
import { ProviderStatus, Title } from '../db/models';
import { audit } from '../lib/audit';
import { titleDetail } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import { searchIndex } from '../search';
import { enrichTitle, type TitleLean } from '../sync/enrich';
import type { SyncService } from '../sync/service';

export async function adminLibraryRoutes(
  app: FastifyInstance,
  { providers, sync }: { providers: Providers; sync: SyncService },
) {
  /** Every provider with its license and health. */
  app.get('/v1/admin/providers', async (req) => {
    requireAdmin(req);
    const status = await ProviderStatus.find().lean();
    const byId = new Map(status.map((s) => [s.providerId, s]));
    return {
      providers: providers.registry.list().map((p) => {
        const s = byId.get(p.id);
        return {
          ...p,
          lastSyncAt: s?.lastSyncAt ?? null,
          lastSuccessAt: s?.lastSuccessAt ?? null,
          lastError: s?.lastError ?? null,
          requests: s?.itemsSynced ?? 0,
          healthy: s ? !s.lastError : null,
        };
      }),
      mediaRoot: providers.library?.root ?? null,
    };
  });

  app.get('/v1/admin/library', async (req) => {
    requireAdmin(req);
    const counts = await Title.aggregate<{ _id: string | null; n: number }>([
      { $group: { _id: '$metadata.status', n: { $sum: 1 } } },
    ]);
    const unmatched = await Title.find(
      { 'metadata.status': 'UNMATCHED', missing: { $ne: true } },
      { name: 1, year: 1, slug: 1, libraryPath: 1, kind: 1 },
    )
      .limit(50)
      .lean();
    return {
      running: sync.running,
      last: sync.last,
      metadata: Object.fromEntries(counts.map((c) => [c._id ?? 'PENDING', c.n])),
      unmatched: unmatched.map((u) => ({
        id: String(u._id),
        name: u.name,
        year: u.year ?? null,
        slug: u.slug,
        kind: u.kind,
        path: u.libraryPath ?? null,
      })),
    };
  });

  /** Scan now (returns immediately; poll GET /v1/admin/library). */
  app.post('/v1/admin/library/scan', async (req, reply) => {
    const auth = requireAdmin(req);
    void sync.run();
    await audit(auth.user.id, 'library.scan');
    return reply.code(202).send({ started: true });
  });

  /** Fix a wrong or missing match by hand: { provider: "tmdb", id: "movie:603" } or { provider: "anilist", id: "21" }. */
  app.post(
    '/v1/admin/titles/:id/match',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req) => {
      const auth = requireAdmin(req);
      const { id } = req.params as { id: string };
      if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound();
      const body = parse(
        req,
        z.discriminatedUnion('provider', [
          z.object({ provider: z.literal('tmdb'), id: z.string().regex(/^(movie|tv):\d+$/) }),
          z.object({ provider: z.literal('anilist'), id: z.string().regex(/^\d+$/) }),
        ]),
        req.body,
      );
      const t = await Title.findById(id).lean();
      if (!t) throw app.httpErrors.notFound();
      if (t.maturity === 'ADULT_18_PLUS')
        throw app.httpErrors.badRequest('18+ titles are never sent to outside services');
      if (body.provider === 'tmdb' && !providers.tmdb)
        throw app.httpErrors.badRequest('TMDB is not configured');
      await enrichTitle(providers, t as unknown as TitleLean, body);
      await audit(auth.user.id, 'title.match', id, body);
      searchIndex.invalidate();
      return { title: titleDetail((await Title.findById(id).lean())!) };
    },
  );
}
