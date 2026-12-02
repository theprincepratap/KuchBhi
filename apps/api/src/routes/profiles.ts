import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { hashSecret, verifySecret } from '../auth/crypto';
import { publicProfile } from '../auth/serialize';
import { ADULT_UNLOCK_MINUTES, requireAuth, requireNotKids, requireProfile } from '../auth/session';
import {
  MAX_PROFILES_PER_USER,
  MyList,
  Profile,
  Rating,
  Session,
  User,
  WatchProgress,
  Notification,
} from '../db/models';
import { audit } from '../lib/audit';
import { parse } from '../lib/validate';
import { pin, secretRateLimit } from './auth';

const name = z.string().trim().min(1, 'Enter a name').max(30);
const avatar = z.string().regex(/^avatar-\d{1,2}$/);

export async function profileRoutes(app: FastifyInstance) {
  const idParam = (req: { params: unknown }) => {
    const { id } = req.params as { id: string };
    if (!Types.ObjectId.isValid(id)) throw app.httpErrors.notFound('Profile not found');
    return id;
  };

  async function ownProfile(userId: string, id: string, select = '') {
    const profile = await Profile.findOne({ _id: id, userId }).select(select).lean();
    if (!profile) throw app.httpErrors.notFound('Profile not found');
    return profile;
  }

  app.get('/v1/profiles', async (req) => {
    const auth = requireAuth(req);
    const profiles = await Profile.find({ userId: auth.user.id })
      .select('+pinHash')
      .sort({ createdAt: 1 })
      .lean();
    return {
      profiles: profiles.map(publicProfile),
      max: MAX_PROFILES_PER_USER,
      current: auth.profile?.id ?? null,
    };
  });

  app.post('/v1/profiles', async (req, reply) => {
    const auth = requireNotKids(req);
    const body = parse(
      req,
      z.object({ name, avatar: avatar.default('avatar-1'), isKids: z.boolean().default(false) }),
      req.body,
    );
    if ((await Profile.countDocuments({ userId: auth.user.id })) >= MAX_PROFILES_PER_USER) {
      throw app.httpErrors.badRequest(`You can have up to ${MAX_PROFILES_PER_USER} profiles`);
    }
    if (body.isKids && !auth.user.hasAccountPin) {
      throw app.httpErrors.preconditionRequired(
        'Set an account PIN first: it is needed to leave Kids profiles',
      );
    }
    if (await Profile.exists({ userId: auth.user.id, name: body.name })) {
      throw app.httpErrors.conflict('You already have a profile with that name');
    }
    const profile = await Profile.create({ userId: auth.user.id, ...body });
    return reply.code(201).send({ profile: publicProfile(profile.toObject()) });
  });

  app.patch('/v1/profiles/:id', async (req) => {
    const auth = requireNotKids(req);
    const id = idParam(req);
    const body = parse(
      req,
      z.object({
        name: name.optional(),
        avatar: avatar.optional(),
        isKids: z.boolean().optional(),
        adultKeepHistory: z.boolean().optional(),
      }),
      req.body,
    );
    const current = await ownProfile(auth.user.id, id);
    if (body.isKids === true && !current.isKids) {
      if (!auth.user.hasAccountPin)
        throw app.httpErrors.preconditionRequired('Set an account PIN first');
      // Turning a profile into a Kids profile also switches off its 18+ section.
      Object.assign(body, { adultEnabled: false, adultPinHash: null, adultKeepHistory: false });
    }
    try {
      const updated = await Profile.findOneAndUpdate({ _id: id, userId: auth.user.id }, body, {
        returnDocument: 'after',
        runValidators: true,
      })
        .select('+pinHash')
        .lean();
      return { profile: publicProfile(updated!) };
    } catch (err) {
      if ((err as { code?: number }).code === 11000)
        throw app.httpErrors.conflict('You already have a profile with that name');
      throw err;
    }
  });

  app.delete('/v1/profiles/:id', async (req) => {
    const auth = requireNotKids(req);
    const id = idParam(req);
    await ownProfile(auth.user.id, id);
    if ((await Profile.countDocuments({ userId: auth.user.id })) <= 1) {
      throw app.httpErrors.badRequest('You need at least one profile');
    }
    // No foreign keys in MongoDB: clean up everything that belongs to the profile.
    await Promise.all([
      WatchProgress.deleteMany({ profileId: id }),
      MyList.deleteMany({ profileId: id }),
      Rating.deleteMany({ profileId: id }),
      Notification.deleteMany({ profileId: id }),
      Session.updateMany({ profileId: id }, { $unset: { profileId: 1, adultUnlockedUntil: 1 } }),
    ]);
    await Profile.deleteOne({ _id: id, userId: auth.user.id });
    return { ok: true };
  });

  /**
   * Switch to a profile. Rules:
   * - a PIN-locked profile needs its PIN;
   * - leaving a Kids profile for a non-Kids one needs the account PIN;
   * - switching always re-locks the 18+ section.
   */
  app.post('/v1/profiles/:id/select', { config: secretRateLimit }, async (req) => {
    const auth = requireAuth(req);
    const id = idParam(req);
    const body = parse(
      req,
      z.object({ pin: pin.optional(), accountPin: pin.optional() }),
      req.body ?? {},
    );
    const target = await ownProfile(auth.user.id, id, '+pinHash');

    if (auth.profile?.isKids && !target.isKids && auth.profile.id !== id) {
      const user = await User.findById(auth.user.id).select('+accountPinHash').lean();
      if (!body.accountPin) throw app.httpErrors.unauthorized('ACCOUNT_PIN_REQUIRED');
      if (!(await verifySecret(body.accountPin, user?.accountPinHash)))
        throw app.httpErrors.unauthorized('Wrong account PIN');
    }
    if (target.pinHash && auth.profile?.id !== id) {
      if (!body.pin) throw app.httpErrors.unauthorized('PROFILE_PIN_REQUIRED');
      if (!(await verifySecret(body.pin, target.pinHash)))
        throw app.httpErrors.unauthorized('Wrong PIN');
    }
    await Session.updateOne(
      { _id: auth.sessionId },
      { profileId: id, $unset: { adultUnlockedUntil: 1 } },
    );
    return { profile: publicProfile(target) };
  });

  /** Set or remove a profile's PIN. Requires the account password. */
  app.put('/v1/profiles/:id/pin', { config: secretRateLimit }, async (req) => {
    const auth = requireNotKids(req);
    const id = idParam(req);
    const body = parse(
      req,
      z.object({ password: z.string().min(1), pin: pin.nullable() }),
      req.body,
    );
    await ownProfile(auth.user.id, id);
    const user = await User.findById(auth.user.id).select('+passwordHash').lean();
    if (!(await verifySecret(body.password, user?.passwordHash)))
      throw app.httpErrors.unauthorized('Wrong password');
    await Profile.updateOne({ _id: id }, { pinHash: body.pin ? await hashSecret(body.pin) : null });
    return { ok: true };
  });

  /**
   * Parental control: cap what a (non-Kids) profile can see. Needs the account PIN, or the
   * password if no account PIN is set, so a teenager can't lift their own cap.
   */
  app.put('/v1/profiles/:id/controls', { config: secretRateLimit }, async (req) => {
    const auth = requireNotKids(req);
    const id = idParam(req);
    const body = parse(
      req,
      z.object({
        maxMaturity: z.enum(['TEEN', 'ADULT_GENERAL']).nullable(),
        accountPin: pin.optional(),
        password: z.string().optional(),
      }),
      req.body,
    );
    const user = await User.findById(auth.user.id).select('+accountPinHash +passwordHash').lean();
    const ok = user?.accountPinHash
      ? body.accountPin && (await verifySecret(body.accountPin, user.accountPinHash))
      : body.password && (await verifySecret(body.password, user?.passwordHash));
    if (!ok)
      throw app.httpErrors.unauthorized(
        user?.accountPinHash ? 'Wrong account PIN' : 'Wrong password',
      );
    const profile = await ownProfile(auth.user.id, id);
    if (profile.isKids)
      throw app.httpErrors.badRequest('Kids profiles are already limited to kids titles');
    const update: Record<string, unknown> = { maxMaturity: body.maxMaturity };
    // A capped profile can't keep the 18+ section.
    if (body.maxMaturity)
      Object.assign(update, { adultEnabled: false, adultPinHash: null, adultKeepHistory: false });
    await Profile.updateOne({ _id: id }, update);
    await Session.updateMany({ profileId: id }, { $unset: { adultUnlockedUntil: 1 } });
    await audit(auth.user.id, 'profile.controls', id, { maxMaturity: body.maxMaturity });
    return { ok: true };
  });

  app.put('/v1/profiles/:id/preferences', async (req) => {
    const auth = requireAuth(req);
    const id = idParam(req);
    // A Kids profile may set its own preferences, but only its own.
    if (auth.profile?.isKids && auth.profile.id !== id)
      throw app.httpErrors.forbidden('Not available on a Kids profile');
    const list = z.array(z.string().max(40)).max(30);
    const body = parse(
      req,
      z.object({
        categories: list.optional(),
        languages: list.optional(),
        genres: list.optional(),
        subtitleLang: z.string().max(10).nullable().optional(),
        audioLang: z.string().max(10).nullable().optional(),
        autoplayNext: z.boolean().optional(),
        autoplayPreviews: z.boolean().optional(),
      }),
      req.body,
    );
    const set: Record<string, unknown> = { onboarded: true };
    for (const [k, v] of Object.entries(body)) if (v !== undefined) set[`preferences.${k}`] = v;
    const updated = await Profile.findOneAndUpdate(
      { _id: id, userId: auth.user.id },
      { $set: set },
      { returnDocument: 'after' },
    )
      .select('+pinHash')
      .lean();
    if (!updated) throw app.httpErrors.notFound('Profile not found');
    return { profile: publicProfile(updated) };
  });

  // ---- 18+ section ------------------------------------------------------------------------

  /** Turn the 18+ section on (with its own PIN) or off for a profile. Account owner only. */
  app.put('/v1/profiles/:id/adult', { config: secretRateLimit }, async (req) => {
    const auth = requireNotKids(req);
    const id = idParam(req);
    const body = parse(
      req,
      z.discriminatedUnion('enabled', [
        z.object({ enabled: z.literal(true), password: z.string().min(1), adultPin: pin }),
        z.object({ enabled: z.literal(false), password: z.string().min(1) }),
      ]),
      req.body,
    );
    const user = await User.findById(auth.user.id).select('+passwordHash').lean();
    if (!(await verifySecret(body.password, user?.passwordHash)))
      throw app.httpErrors.unauthorized('Wrong password');
    const profile = await ownProfile(auth.user.id, id);

    if (body.enabled) {
      if (profile.maxMaturity)
        throw app.httpErrors.forbidden('This profile has a maturity limit. Remove it first.');
      if (!auth.user.adultConfirmed)
        throw app.httpErrors.forbidden('Your account is not confirmed as 18+. Ask the admin.');
      if (profile.isKids)
        throw app.httpErrors.forbidden('Kids profiles cannot use the 18+ section');
      await Profile.updateOne(
        { _id: id },
        { adultEnabled: true, adultPinHash: await hashSecret(body.adultPin) },
      );
    } else {
      await Profile.updateOne(
        { _id: id },
        { adultEnabled: false, adultPinHash: null, adultKeepHistory: false },
      );
      await Session.updateMany({ profileId: id }, { $unset: { adultUnlockedUntil: 1 } });
    }
    await audit(auth.user.id, body.enabled ? 'profile.adult.enable' : 'profile.adult.disable', id);
    return { ok: true };
  });

  app.post(
    '/v1/adult/unlock',
    { config: { rateLimit: { max: 5, timeWindow: '5 minutes' } } },
    async (req) => {
      const auth = requireProfile(req);
      if (!auth.user.adultConfirmed || auth.profile.isKids || !auth.profile.adultEnabled) {
        throw app.httpErrors.forbidden('The 18+ section is not enabled for this profile');
      }
      const body = parse(req, z.object({ pin }), req.body);
      const profile = await Profile.findById(auth.profile.id).select('+adultPinHash').lean();
      if (!(await verifySecret(body.pin, profile?.adultPinHash)))
        throw app.httpErrors.unauthorized('Wrong PIN');
      const until = new Date(Date.now() + ADULT_UNLOCK_MINUTES * 60 * 1000);
      await Session.updateOne({ _id: auth.sessionId }, { adultUnlockedUntil: until });
      return { adultUnlockedUntil: until };
    },
  );

  app.post('/v1/adult/lock', async (req) => {
    const auth = requireAuth(req);
    await Session.updateOne({ _id: auth.sessionId }, { $unset: { adultUnlockedUntil: 1 } });
    return { ok: true };
  });
}
