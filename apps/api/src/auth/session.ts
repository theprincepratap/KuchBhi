import type { ViewerContext } from '@kuchbhi/types';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Types } from 'mongoose';
import type { Env } from '../config/env';
import { Profile, Session, User } from '../db/models';
import { newToken, sha256 } from './crypto';
import { publicProfile, publicUser } from './serialize';

export const SESSION_COOKIE = 'kb_session';
const SESSION_DAYS = 30;
/** How long the 18+ section stays unlocked after entering its PIN. */
export const ADULT_UNLOCK_MINUTES = 60;

export type AuthUser = ReturnType<typeof publicUser>;
export type AuthProfile = ReturnType<typeof publicProfile>;

export interface AuthState {
  sessionId: string;
  user: AuthUser;
  profile: AuthProfile | null;
  adultUnlockedUntil: Date | null;
  viewer: ViewerContext;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthState | null;
  }
}

/** The safest viewer when no profile is selected: regular, never 18+. */
function viewerFor(
  user: AuthUser,
  profile: AuthProfile | null,
  adultUnlockedUntil: Date | null,
): ViewerContext {
  return {
    isKids: profile?.isKids ?? false,
    maxMaturity: profile?.isKids ? 'KIDS' : (profile?.maxMaturity ?? null),
    accountAdultConfirmed: user.adultConfirmed,
    profileAdultEnabled: profile?.adultEnabled ?? false,
    adultUnlocked: Boolean(profile && adultUnlockedUntil && adultUnlockedUntil > new Date()),
  };
}

/**
 * Short-lived cache of resolved sessions (MongoDB Atlas is ~30 ms away; a session lookup
 * is 3 queries). Any state-changing request clears the caller's entries before the
 * response is sent, and admin changes clear everything, so changes apply immediately.
 */
const CACHE_TTL_MS = 10_000;
const authCache = new Map<
  string,
  {
    at: number;
    session: { _id: unknown; lastSeenAt?: Date | null; adultUnlockedUntil?: Date | null };
    user: AuthUser;
    profile: AuthProfile | null;
  }
>();

export function clearAuthCache(userId?: string) {
  if (!userId) return authCache.clear();
  for (const [k, v] of authCache) if (v.user.id === userId) authCache.delete(k);
}

export async function registerSessions(app: FastifyInstance) {
  app.decorateRequest('auth', null);

  app.addHook('onSend', async (req) => {
    if (req.method === 'GET' || req.method === 'HEAD') return;
    if (req.url.startsWith('/v1/admin/')) clearAuthCache();
    else if (req.auth) clearAuthCache(req.auth.user.id);
  });

  // CSRF: state-changing requests must carry a custom header. Browsers can't send it
  // cross-site without a CORS preflight, which our CORS policy refuses.
  app.addHook('onRequest', async (req, reply) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    if (req.headers['x-kb-csrf'] !== '1') {
      return reply
        .code(403)
        .send({ statusCode: 403, error: 'Forbidden', message: 'Missing CSRF header' });
    }
  });

  app.addHook('preHandler', async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const tokenHash = sha256(token);
    const cached = authCache.get(tokenHash);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      const until = cached.session.adultUnlockedUntil ?? null;
      req.auth = {
        sessionId: String(cached.session._id),
        user: cached.user,
        profile: cached.profile,
        adultUnlockedUntil: until,
        viewer: viewerFor(cached.user, cached.profile, until),
      };
      return;
    }
    authCache.delete(tokenHash);
    const session = await Session.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
    if (!session) return;
    const user = await User.findById(session.userId).select('+accountPinHash').lean();
    if (!user || user.disabled) return;
    const profile = session.profileId
      ? await Profile.findOne({ _id: session.profileId, userId: user._id })
          .select('+pinHash')
          .lean()
      : null;

    const authUser = publicUser(user);
    const authProfile = profile ? publicProfile(profile) : null;
    const adultUnlockedUntil = session.adultUnlockedUntil ?? null;
    req.auth = {
      sessionId: String(session._id),
      user: authUser,
      profile: authProfile,
      adultUnlockedUntil,
      viewer: viewerFor(authUser, authProfile, adultUnlockedUntil),
    };
    if (authCache.size > 500) authCache.clear();
    authCache.set(tokenHash, { at: Date.now(), session, user: authUser, profile: authProfile });

    // Touch at most once an hour to avoid a write per request.
    if (Date.now() - new Date(session.lastSeenAt ?? 0).getTime() > 60 * 60 * 1000) {
      void Session.updateOne({ _id: session._id }, { lastSeenAt: new Date() }).exec();
    }
  });
}

export async function startSession(
  req: FastifyRequest,
  reply: FastifyReply,
  userId: Types.ObjectId | string,
  env: Env,
) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await Session.create({
    tokenHash: sha256(token),
    userId,
    expiresAt,
    device: { userAgent: req.headers['user-agent']?.slice(0, 300), ip: req.ip },
  });
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
    expires: expiresAt,
  });
}

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  if (req.auth) {
    await Session.deleteOne({ _id: req.auth.sessionId });
    clearAuthCache(req.auth.user.id);
  }
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

// ---- guards ---------------------------------------------------------------------------

export function requireAuth(req: FastifyRequest): AuthState {
  if (!req.auth) throw req.server.httpErrors.unauthorized('Please sign in');
  return req.auth;
}

export function requireProfile(req: FastifyRequest): AuthState & { profile: AuthProfile } {
  const auth = requireAuth(req);
  if (!auth.profile) throw req.server.httpErrors.preconditionRequired('Choose a profile first');
  return auth as AuthState & { profile: AuthProfile };
}

/** Kids profiles can't manage profiles, PINs, invites or settings. */
export function requireNotKids(req: FastifyRequest): AuthState {
  const auth = requireAuth(req);
  if (auth.profile?.isKids)
    throw req.server.httpErrors.forbidden('Not available on a Kids profile');
  return auth;
}

export function requireAdmin(req: FastifyRequest): AuthState {
  const auth = requireNotKids(req);
  if (auth.user.role !== 'ADMIN') throw req.server.httpErrors.forbidden('Admins only');
  return auth;
}
