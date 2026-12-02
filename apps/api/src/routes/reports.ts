import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireProfile } from '../auth/session';
import { titleAccessFilter } from '../db/access';
import { Report, Title } from '../db/models';
import { parse } from '../lib/validate';

export async function reportRoutes(app: FastifyInstance) {
  /** "Report a problem" on a title: broken file, wrong info, wrong rating… */
  app.post(
    '/v1/reports',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const auth = requireProfile(req);
      const body = parse(
        req,
        z.object({
          titleId: z.string().refine((v) => Types.ObjectId.isValid(v)),
          reason: z.enum(['BROKEN', 'WRONG_INFO', 'WRONG_RATING', 'SUBTITLES', 'OTHER']),
          note: z.string().trim().max(500).optional(),
        }),
        req.body,
      );
      const t = await Title.exists({ _id: body.titleId, ...titleAccessFilter(auth.viewer) });
      if (!t) throw app.httpErrors.notFound();
      await Report.create({
        profileId: auth.profile.id,
        titleId: body.titleId,
        reason: body.reason,
        note: body.note,
      });
      return reply.code(201).send({ ok: true });
    },
  );
}
