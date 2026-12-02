import type { FastifyInstance } from 'fastify';
import { requireProfile } from '../auth/session';
import { Notification } from '../db/models';

export async function notificationRoutes(app: FastifyInstance) {
  app.get('/v1/notifications', async (req) => {
    const auth = requireProfile(req);
    const items = await Notification.find({ profileId: auth.profile.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return {
      unread: items.filter((n) => !n.readAt).length,
      items: items.map((n) => ({
        id: String(n._id),
        type: n.type,
        title: n.title,
        body: n.body ?? null,
        link: n.link ?? null,
        read: Boolean(n.readAt),
        at: n.createdAt,
      })),
    };
  });

  app.post('/v1/notifications/read', async (req) => {
    const auth = requireProfile(req);
    await Notification.updateMany(
      { profileId: auth.profile.id, readAt: null },
      { readAt: new Date() },
    );
    return { ok: true };
  });
}
