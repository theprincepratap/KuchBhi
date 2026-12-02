import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis | null;
  }
}

export async function registerRedis(app: FastifyInstance, url: string, disabled: boolean) {
  if (disabled) {
    app.decorate('redis', null);
    return;
  }
  const redis = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2 });
  try {
    await redis.connect();
  } catch (err) {
    app.log.warn({ err }, 'Redis unavailable: continuing without cache');
  }
  app.decorate('redis', redis);
  app.addHook('onClose', async () => {
    redis.disconnect();
  });
}
