import { z } from 'zod';
import { MaturityRating } from './content';

/** Categories are data-driven (stored in the DB); this is their wire shape. */
export const Category = z.object({
  id: z.string(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  description: z.string().nullable(),
  icon: z.string(),
  gradient: z.tuple([z.string(), z.string()]),
  order: z.number().int(),
  visible: z.boolean(),
  /** Highest maturity rating shown in this category. */
  maxMaturity: MaturityRating,
  requiresAgeVerification: z.boolean(),
  kidsSafe: z.boolean(),
});
export type Category = z.infer<typeof Category>;
