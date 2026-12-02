import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { newToken, sha256 } from '../auth/crypto';
import { requireAdmin } from '../auth/session';
import type { Env } from '../config/env';
import { Invite, Profile, Session, User } from '../db/models';
import { audit } from '../lib/audit';
import { parse } from '../lib/validate';

const INVITE_DAYS = 7;

export async function inviteRoutes(app: FastifyInstance, { env }: { env: Env }) {
  app.get('/v1/admin/invites', async (req) => {
    requireAdmin(req);
    const invites = await Invite.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('usedBy', 'name email')
      .lean();
    return {
      invites: invites.map((i) => ({
        id: String(i._id),
        email: i.email ?? null,
        adultConfirmed: Boolean(i.adultConfirmed),
        expiresAt: i.expiresAt,
        expired: i.expiresAt < new Date(),
        usedAt: i.usedAt ?? null,
        usedBy: i.usedBy ? { name: (i.usedBy as unknown as { name: string }).name } : null,
        createdAt: i.createdAt,
      })),
    };
  });

  /** Create an invite. The code is returned once and only its hash is stored. */
  app.post('/v1/admin/invites', async (req, reply) => {
    const auth = requireAdmin(req);
    const body = parse(
      req,
      z.object({
        email: z
          .string()
          .trim()
          .toLowerCase()
          .email()
          .optional()
          .or(z.literal('').transform(() => undefined)),
        adultConfirmed: z.boolean().default(false),
      }),
      req.body,
    );
    const code = newToken(18);
    const invite = await Invite.create({
      codeHash: sha256(code),
      email: body.email,
      adultConfirmed: body.adultConfirmed,
      createdBy: auth.user.id,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    });
    await audit(auth.user.id, 'invite.create', String(invite._id), {
      email: body.email,
      adultConfirmed: body.adultConfirmed,
    });
    return reply.code(201).send({
      id: String(invite._id),
      link: `${env.APP_URL}/join/${code}`,
      expiresAt: invite.expiresAt,
    });
  });

  app.delete('/v1/admin/invites/:id', async (req) => {
    const auth = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound();
    await Invite.deleteOne({ _id: id, usedAt: null });
    await audit(auth.user.id, 'invite.revoke', id);
    return { ok: true };
  });

  app.get('/v1/admin/users', async (req) => {
    requireAdmin(req);
    const users = await User.find().sort({ createdAt: 1 }).lean();
    return {
      users: users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        adultConfirmed: Boolean(u.adultConfirmed),
        disabled: Boolean(u.disabled),
        lastLoginAt: u.lastLoginAt ?? null,
      })),
    };
  });

  app.patch('/v1/admin/users/:id', async (req) => {
    const auth = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound();
    const body = parse(
      req,
      z.object({ adultConfirmed: z.boolean().optional(), disabled: z.boolean().optional() }),
      req.body,
    );
    if (id === auth.user.id && body.disabled)
      throw app.httpErrors.badRequest("You can't disable your own account");
    await User.updateOne({ _id: id }, body);
    if (body.disabled) {
      await Session.deleteMany({ userId: id });
    }
    if (body.adultConfirmed === false) {
      // Revoking 18+ confirmation switches the section off on all of that user's profiles.
      await Profile.updateMany(
        { userId: id },
        { adultEnabled: false, adultPinHash: null, adultKeepHistory: false },
      );
      await Session.updateMany({ userId: id }, { $unset: { adultUnlockedUntil: 1 } });
    }
    await audit(auth.user.id, 'user.update', id, body);
    return { ok: true };
  });
}
