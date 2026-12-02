import { type InferSchemaType, model, Schema, type Types } from 'mongoose';
import { baseOptions, MATURITIES, mediaSchema, TITLE_KINDS } from './_shared';

/** Data-driven home-screen categories: the admin can add, hide or reorder them without code changes. */
const categorySchema = new Schema(
  {
    slug: { type: String, required: true, match: /^[a-z0-9-]+$/ },
    name: { type: String, required: true },
    description: { type: String, default: null },
    icon: { type: String, required: true }, // emoji or lucide icon name
    gradient: { type: [String], validate: (v: string[]) => v.length === 2 },
    order: { type: Number, required: true },
    visible: { type: Boolean, default: true },
    maxMaturity: { type: String, enum: MATURITIES, default: 'ADULT_GENERAL' },
    /** Only shown to viewers who pass `canAccessAdult`. */
    requiresAdult: { type: Boolean, default: false },
    kidsSafe: { type: Boolean, default: false },
    /** Library sub-folders that feed this category, e.g. ["movies/bollywood"]. */
    libraryFolders: { type: [String], default: [] },
  },
  baseOptions,
);
categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ order: 1 });

const genreSchema = new Schema(
  {
    slug: { type: String, required: true },
    name: { type: String, required: true },
    tmdbIds: [Number],
  },
  baseOptions,
);
genreSchema.index({ slug: 1 }, { unique: true });

const languageSchema = new Schema(
  { code: { type: String, required: true }, name: String, nativeName: String, indian: Boolean },
  baseOptions,
);
languageSchema.index({ code: 1 }, { unique: true });

const castSchema = new Schema(
  { name: String, character: String, job: String, photoUrl: String, tmdbId: Number },
  { _id: false },
);

const episodeSchema = new Schema(
  {
    number: { type: Number, required: true },
    name: { type: String, default: '' },
    overview: { type: String, default: '' },
    runtimeMinutes: Number,
    stillUrl: String,
    airDate: String,
    introStart: Number,
    introEnd: Number,
    recapEnd: Number,
    creditsStart: Number,
    media: { type: mediaSchema, default: null },
  },
  { _id: false },
);

const seasonSchema = new Schema(
  {
    number: { type: Number, required: true },
    name: String,
    posterUrl: String,
    episodes: [episodeSchema],
  },
  { _id: false },
);

/**
 * A movie, series, short or live channel. Series keep their seasons and episodes inside
 * the document: a personal library rarely has more than a few hundred episodes per show.
 */
const titleSchema = new Schema(
  {
    kind: { type: String, enum: TITLE_KINDS, required: true },
    name: { type: String, required: true },
    originalName: String,
    slug: { type: String, required: true },
    overview: { type: String, default: '' },
    tagline: String,
    year: Number,
    runtimeMinutes: Number,
    languages: { type: [String], default: [] },
    genres: { type: [String], default: [] },
    categories: { type: [String], default: [] },
    rating: { type: Number, min: 0, max: 10 },
    maturity: { type: String, enum: MATURITIES, required: true },
    images: { poster: String, backdrop: String, logo: String },
    trailer: { provider: String, ref: String },
    externalIds: {
      tmdb: Number,
      imdb: String,
      anilist: Number,
      mal: Number,
      youtube: String,
      archive: String,
    },
    cast: [castSchema],
    /** Playable source for a movie or short. Series use seasons[].episodes[].media. */
    media: { type: mediaSchema, default: null },
    seasons: [seasonSchema],
    /** Credits and license note shown on the title page (e.g. Creative Commons attribution). */
    attribution: String,
    /** Local library: the item's path relative to MEDIA_ROOT (a file or folder). */
    libraryPath: String,
    /** File no longer on disk: hidden, but kept so history and lists survive a re-add. */
    missing: { type: Boolean, default: false },
    metadata: {
      status: {
        type: String,
        enum: ['PENDING', 'MATCHED', 'UNMATCHED', 'MANUAL', 'SKIPPED'],
        default: 'PENDING',
      },
      provider: String,
      matchScore: Number,
      attempts: { type: Number, default: 0 },
      lastAttemptAt: Date,
      error: String,
    },
    /** Third-party ratings from OMDb. */
    ratings: {
      imdb: Number,
      imdbVotes: Number,
      rottenTomatoes: Number,
      metacritic: Number,
      awards: String,
      certification: String,
    },
    popularity: { type: Number, default: 0 },
    featured: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
    lastSyncedAt: Date,
  },
  baseOptions,
);
titleSchema.index({ slug: 1 }, { unique: true });
titleSchema.index(
  { libraryPath: 1 },
  { unique: true, partialFilterExpression: { libraryPath: { $type: 'string' } } },
);
titleSchema.index({ 'metadata.status': 1, 'metadata.lastAttemptAt': 1 });
titleSchema.index({ categories: 1, maturity: 1, createdAt: -1 });
titleSchema.index({ maturity: 1, popularity: -1 });
titleSchema.index(
  { 'externalIds.tmdb': 1, kind: 1 },
  { unique: true, partialFilterExpression: { 'externalIds.tmdb': { $exists: true } } },
);
titleSchema.index(
  { 'media.provider': 1, 'media.ref': 1 },
  { unique: true, partialFilterExpression: { 'media.ref': { $exists: true } } },
);
titleSchema.index(
  { name: 'text', originalName: 'text', overview: 'text', 'cast.name': 'text' },
  {
    weights: { name: 10, originalName: 8, 'cast.name': 4, overview: 1 },
    name: 'title_search',
    default_language: 'none',
  },
);

const liveEventSchema = new Schema(
  {
    sport: { type: String, required: true },
    name: { type: String, required: true },
    competition: String,
    startsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED'],
      default: 'SCHEDULED',
    },
    teams: [{ _id: false, name: String, shortName: String, logoUrl: String, score: String }],
    venue: String,
    summary: String,
    provider: { type: String, required: true },
    providerRef: { type: String, required: true },
    highlightsYoutubeId: String,
  },
  baseOptions,
);
liveEventSchema.index({ provider: 1, providerRef: 1 }, { unique: true });
liveEventSchema.index({ sport: 1, status: 1, startsAt: 1 });

export type TitleDoc = InferSchemaType<typeof titleSchema> & { _id: Types.ObjectId };
export type CategoryDoc = InferSchemaType<typeof categorySchema> & { _id: Types.ObjectId };

export const Category = model('Category', categorySchema);
export const Genre = model('Genre', genreSchema);
export const Language = model('Language', languageSchema);
export const Title = model('Title', titleSchema);
export const LiveEvent = model('LiveEvent', liveEventSchema);
