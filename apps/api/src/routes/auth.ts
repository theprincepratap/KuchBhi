import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { fakeVerify, hashSecret, sha256, verifySecret } from '../auth/crypto';
import { publicUser } from '../auth/serialize';
import { endSession, requireAuth, requireNotKids, startSession } from '../auth/session';
import type { Env } from '../config/env';
import { Invite, Profile, User } from '../db/models';
import { audit } from '../lib/audit';
import { parse } from '../lib/validate';

const email = z.string().trim().toLowerCase().email('Enter a valid email');
const password = z.string().min(8, 'Use at least 8 characters').max(200);
export const pin = z.string().regex(/^\d{4}$/, 'PIN must be 4 digits');

/** Strict limit for anything that checks a password, PIN or invite code. */
/** Strict limit for anything that checks a password, PIN or invite code (AUTH_RATE_LIMIT per minute, default 10). */
export const secretRateLimit = {
  rateLimit: { max: Number(process.env.AUTH_RATE_LIMIT) || 10, timeWindow: '1 minute' },
};

export async function authRoutes(app: FastifyInstance, { env }: { env: Env }) {
  app.post('/v1/auth/login', { config: secretRateLimit }, async (req, reply) => {
    const body = parse(req, z.object({ email, password: z.string().min(1).max(200) }), req.body);
    const user = await User.findOne({ email: body.email })
      .select('+passwordHash +accountPinHash')
      .lean();
    if (!user || user.disabled) {
      await fakeVerify(body.password);
      throw app.httpErrors.unauthorized('Wrong email or password');
    }
    if (!(await verifySecret(body.password, user.passwordHash))) {
      throw app.httpErrors.unauthorized('Wrong email or password');
    }
    await startSession(req, reply, user._id, env);
    await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
    return { user: publicUser(user) };
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    await endSession(req, reply);
    return { ok: true };
  });

  app.get('/v1/auth/me', async (req) => {
    const auth = requireAuth(req);
    return {
      user: auth.user,
      profile: auth.profile,
      adultUnlocked: auth.viewer.adultUnlocked,
      adultUnlockedUntil: auth.viewer.adultUnlocked ? auth.adultUnlockedUntil : null,
    };
  });

  // ---- invites (public side) ----------------------------------------------------------

  app.get('/v1/invites/:code', { config: secretRateLimit }, async (req) => {
    const { code } = req.params as { code: string };
    const invite = await Invite.findOne({ codeHash: sha256(code) }).lean();
    if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
      throw app.httpErrors.notFound('This invite link is invalid or has expired');
    }
    return { email: invite.email ?? null, expiresAt: invite.expiresAt };
  });

  app.post('/v1/auth/register', { config: secretRateLimit }, async (req, reply) => {
    const body = parse(
      req,
      z.object({
        code: z.string().min(10).max(100),
        name: z.string().trim().min(1).max(50),
        email,
        password,
      }),
      req.body,
    );
    // Claim the invite atomically so one code can't create two accounts.
    const invite = await Invite.findOneAndUpdate(
      { codeHash: sha256(body.code), usedAt: null, expiresAt: { $gt: new Date() } },
      { usedAt: new Date() },
      { returnDocument: 'after' },
    ).lean();
    if (!invite) throw app.httpErrors.notFound('This invite link is invalid or has expired');

    const release = () => Invite.updateOne({ _id: invite._id }, { usedAt: null });
    if (invite.email && invite.email !== body.email) {
      await release();
      throw app.httpErrors.badRequest(`This invite is for ${invite.email}`);
    }
    if (await User.exists({ email: body.email })) {
      await release();
      throw app.httpErrors.conflict('An account with this email already exists. Sign in instead.');
    }

    const user = await User.create({
      email: body.email,
      name: body.name,
      passwordHash: await hashSecret(body.password),
      role: 'MEMBER',
      adultConfirmed: Boolean(invite.adultConfirmed),
      invitedBy: invite.createdBy,
    });
    await Invite.updateOne({ _id: invite._id }, { usedBy: user._id });
    await Profile.create({
      userId: user._id,
      name: body.name.split(' ')[0] ?? body.name,
      avatar: 'avatar-1',
    });
    await audit(String(user._id), 'user.register', String(user._id), {
      invite: String(invite._id),
    });
    await startSession(req, reply, user._id, env);
    return reply.code(201).send({ user: publicUser(user) });
  });

  // ---- account security ----------------------------------------------------------------

  /** Set or change the account PIN (needed to leave Kids profiles). Requires the password. */
  app.put('/v1/account/pin', { config: secretRateLimit }, async (req) => {
    const auth = requireNotKids(req);
    const body = parse(req, z.object({ password: z.string().min(1), pin }), req.body);
    const user = await User.findById(auth.user.id).select('+passwordHash').lean();
    if (!user || !(await verifySecret(body.password, user.passwordHash))) {
      throw app.httpErrors.unauthorized('Wrong password');
    }
    await User.updateOne({ _id: user._id }, { accountPinHash: await hashSecret(body.pin) });
    await audit(auth.user.id, 'account.pin.set', auth.user.id);
    return { ok: true };
  });

  app.put('/v1/account/password', { config: secretRateLimit }, async (req, reply) => {
    const auth = requireNotKids(req);
    const body = parse(req, z.object({ current: z.string().min(1), next: password }), req.body);
    const user = await User.findById(auth.user.id).select('+passwordHash').lean();
    if (!user || !(await verifySecret(body.current, user.passwordHash))) {
      throw app.httpErrors.unauthorized('Wrong password');
    }
    await User.updateOne({ _id: user._id }, { passwordHash: await hashSecret(body.next) });
    await audit(auth.user.id, 'account.password.change', auth.user.id);
    return reply.send({ ok: true });
  });
}
