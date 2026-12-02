import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import Fastify from 'fastify';
import type { Env } from './config/env';
import { sha256 } from './auth/crypto';
import { registerSessions } from './auth/session';
import { connectDb, disconnectDb } from './db/connection';
import { registerRedis } from './plugins/redis';
import { Cache } from './lib/cache';
import { createProviders } from './providers';
import { Transcoder } from './stream/transcoder';
import { SyncService } from './sync/service';
import { adminRoutes } from './routes/admin';
import { adminLibraryRoutes } from './routes/admin-library';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { healthRoutes } from './routes/health';
import { homeRoutes } from './routes/home';
import { liveRoutes } from './routes/live';
import { inviteRoutes } from './routes/invites';
import { playRoutes } from './routes/play';
import { notificationRoutes } from './routes/notifications';
import { profileRoutes } from './routes/profiles';
import { reportRoutes } from './routes/reports';
import { searchRoutes } from './routes/search';
import { streamRoutes } from './routes/stream';
import { titleRoutes } from './routes/titles';

export async function buildApp(env: Env) {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      ...(env.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
    },
    trustProxy: true,
  });

  await app.register(sensible);
  await app.register(helmet);
  await app.register(cookie);
  await app.register(cors, {
    origin: env.WEB_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  });
  if (!env.DISABLE_DB) {
    await connectDb(env.MONGODB_URI);
    app.addHook('onClose', () => disconnectDb());
  }
  await registerRedis(app, env.REDIS_URL, env.DISABLE_REDIS);
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: '1 minute',
    // Everyone reaches the API through the web server, so IPs all look the same. Count per
    // signed-in session instead (falling back to the client IP) so one person's wrong PINs
    // can't lock out the others.
    keyGenerator: (req) => {
      const token = req.cookies?.kb_session;
      return token ? `s:${sha256(token)}` : `ip:${req.ip}`;
    },
    ...(app.redis ? { redis: app.redis } : {}),
  });

  const cache = new Cache(app.redis);
  const providers = createProviders(env, cache);
  const sync = new SyncService(providers, env, app.log);
  if (!env.DISABLE_JOBS && !env.DISABLE_DB) {
    sync.start();
    app.addHook('onClose', async () => sync.stop());
  }

  await registerSessions(app);

  await app.register(healthRoutes);
  await app.register(authRoutes, { env });
  await app.register(profileRoutes);
  await app.register(inviteRoutes, { env });
  await app.register(catalogRoutes);
  await app.register(titleRoutes, { providers });
  await app.register(homeRoutes, { providers });
  const transcoder = new Transcoder(env.TRANSCODE_DIR, env.FFMPEG_PATH, app.log);
  app.addHook('onClose', async () => transcoder.close());
  await app.register(playRoutes, { providers, transcoder });
  await app.register(searchRoutes, { providers });
  await app.register(liveRoutes, { providers });
  await app.register(reportRoutes);
  await app.register(streamRoutes, { providers, transcoder, ffmpeg: env.FFMPEG_PATH });
  await app.register(adminLibraryRoutes, { providers, sync });
  await app.register(adminRoutes, { providers, sync });
  await app.register(notificationRoutes);

  return app;
}
