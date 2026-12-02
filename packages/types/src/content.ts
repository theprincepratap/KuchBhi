import { z } from 'zod';

/** Audience rating used to enforce Kids mode and the 18+ gate on the backend. */
export const MaturityRating = z.enum(['KIDS', 'TEEN', 'ADULT_GENERAL', 'ADULT_18_PLUS']);
export type MaturityRating = z.infer<typeof MaturityRating>;

export const TitleKind = z.enum(['MOVIE', 'SERIES', 'LIVE', 'SHORT']);
export type TitleKind = z.infer<typeof TitleKind>;

export const ImageSet = z.object({
  poster: z.string().url().nullable(),
  backdrop: z.string().url().nullable(),
  logo: z.string().url().nullable().optional(),
});

/** Normalized title, produced by every provider adapter. */
export const Title = z.object({
  id: z.string(),
  kind: TitleKind,
  name: z.string(),
  originalName: z.string().optional(),
  overview: z.string().default(''),
  year: z.number().int().nullable(),
  runtimeMinutes: z.number().int().nullable().optional(),
  languages: z.array(z.string()).default([]),
  genres: z.array(z.string()).default([]),
  categorySlugs: z.array(z.string()).default([]),
  rating: z.number().min(0).max(10).nullable(),
  maturity: MaturityRating,
  images: ImageSet,
  trailerUrl: z.string().url().nullable().optional(),
  /** Provider ids, e.g. { tmdb: "603", anilist: "21" }. */
  externalIds: z.record(z.string(), z.string()).default({}),
});
export type Title = z.infer<typeof Title>;

export const Episode = z.object({
  id: z.string(),
  titleId: z.string(),
  season: z.number().int(),
  number: z.number().int(),
  name: z.string(),
  overview: z.string().default(''),
  runtimeMinutes: z.number().int().nullable(),
  stillUrl: z.string().url().nullable(),
  airDate: z.string().nullable(),
  /** Seconds for Skip Intro / Skip Recap markers. */
  introStart: z.number().nullable().optional(),
  introEnd: z.number().nullable().optional(),
});
export type Episode = z.infer<typeof Episode>;

export const LiveEventStatus = z.enum(['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']);

export const LiveEvent = z.object({
  id: z.string(),
  sport: z.string(),
  name: z.string(),
  competition: z.string().nullable(),
  startsAt: z.string(),
  status: LiveEventStatus,
  teams: z.array(
    z.object({ name: z.string(), shortName: z.string().nullable(), score: z.string().nullable() }),
  ),
  venue: z.string().nullable(),
  streamAvailable: z.boolean(),
});
export type LiveEvent = z.infer<typeof LiveEvent>;

export const StreamSource = z.object({
  url: z.string().url(),
  protocol: z.enum(['HLS', 'DASH', 'MP4']),
  /** Signed URLs expire; the player refreshes before this time. */
  expiresAt: z.string().nullable(),
  drm: z
    .object({ system: z.enum(['WIDEVINE', 'FAIRPLAY', 'PLAYREADY']), licenseUrl: z.string().url() })
    .nullable(),
  subtitles: z
    .array(z.object({ lang: z.string(), label: z.string(), url: z.string().url() }))
    .default([]),
});
export type StreamSource = z.infer<typeof StreamSource>;
