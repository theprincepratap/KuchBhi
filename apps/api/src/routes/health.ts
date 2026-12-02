import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { pingDb } from '../db/connection';

export async function healthRoutes(app: FastifyInstance) {
  // Liveness: the process is up.
  app.get('/health', { config: { rateLimit: false } }, async () => ({
    status: 'ok',
    service: 'api',
  }));

  // Readiness: dependencies reachable.
  app.get('/health/ready', { config: { rateLimit: false } }, async (_req, reply) => {
    const checks: Record<string, 'up' | 'down' | 'disabled'> = {};
    checks.mongo =
      mongoose.connection.readyState === 0 ? 'disabled' : (await pingDb()) ? 'up' : 'down';
    if (!app.redis) checks.redis = 'disabled';
    else {
      try {
        checks.redis = (await app.redis.ping()) === 'PONG' ? 'up' : 'down';
      } catch {
        checks.redis = 'down';
      }
    }
    const ok = Object.values(checks).every((s) => s !== 'down');
    return reply.code(ok ? 200 : 503).send({ status: ok ? 'ok' : 'degraded', checks });
  });
}
