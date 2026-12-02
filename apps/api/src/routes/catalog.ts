import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth/session';
import { categoryAccessFilter } from '../db/access';
import { Category, Genre, Language } from '../db/models';

export async function catalogRoutes(app: FastifyInstance) {
  /** Home-screen categories, filtered for the current viewer on the server. */
  app.get('/v1/categories', async (req) => {
    const auth = requireAuth(req);
    const categories = await Category.find(categoryAccessFilter(auth.viewer))
      .sort({ order: 1 })
      .lean();
    return {
      categories: categories.map((c) => ({
        id: String(c._id),
        slug: c.slug,
        name: c.name,
        description: c.description,
        icon: c.icon,
        gradient: c.gradient,
        requiresAdult: Boolean(c.requiresAdult),
      })),
    };
  });

  app.get('/v1/onboarding/options', async (req) => {
    const auth = requireAuth(req);
    const [categories, languages, genres] = await Promise.all([
      Category.find({ ...categoryAccessFilter(auth.viewer), requiresAdult: { $ne: true } })
        .sort({ order: 1 })
        .lean(),
      Language.find().lean(),
      Genre.find().sort({ name: 1 }).lean(),
    ]);
    return {
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        icon: c.icon,
        gradient: c.gradient,
      })),
      languages: languages.map((l) => ({
        code: l.code,
        name: l.name,
        nativeName: l.nativeName,
        indian: Boolean(l.indian),
      })),
      genres: genres.map((g) => ({ slug: g.slug, name: g.name })),
    };
  });
}
