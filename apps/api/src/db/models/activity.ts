import { model, Schema } from 'mongoose';
import { baseOptions, MATURITIES } from './_shared';

/**
 * One row per profile + title + episode. Saved every ~10 s by the player.
 * `maturity` is copied from the title so 18+ rows can be filtered without a join.
 */
const watchProgressSchema = new Schema(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    titleId: { type: Schema.Types.ObjectId, ref: 'Title', required: true },
    season: { type: Number, default: null },
    episode: { type: Number, default: null },
    positionSec: { type: Number, required: true },
    durationSec: { type: Number, required: true },
    completed: { type: Boolean, default: false },
    maturity: { type: String, enum: MATURITIES, required: true },
  },
  baseOptions,
);
watchProgressSchema.index({ profileId: 1, titleId: 1, season: 1, episode: 1 }, { unique: true });
watchProgressSchema.index({ profileId: 1, completed: 1, updatedAt: -1 });

const myListSchema = new Schema(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    titleId: { type: Schema.Types.ObjectId, ref: 'Title', required: true },
    maturity: { type: String, enum: MATURITIES, required: true },
  },
  baseOptions,
);
myListSchema.index({ profileId: 1, titleId: 1 }, { unique: true });
myListSchema.index({ profileId: 1, createdAt: -1 });

/** Netflix-style thumbs: -1 not for me, 1 like, 2 love. */
const ratingSchema = new Schema(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    titleId: { type: Schema.Types.ObjectId, ref: 'Title', required: true },
    value: { type: Number, enum: [-1, 1, 2], required: true },
  },
  baseOptions,
);
ratingSchema.index({ profileId: 1, titleId: 1 }, { unique: true });

const notificationSchema = new Schema(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    type: {
      type: String,
      enum: ['NEW_EPISODE', 'MATCH_START', 'LIBRARY_ADDED', 'SYSTEM'],
      required: true,
    },
    title: { type: String, required: true },
    body: String,
    link: String,
    readAt: Date,
  },
  baseOptions,
);
notificationSchema.index({ profileId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 }); // keep 60 days

/** Seconds watched per profile, title and day: powers admin analytics. */
const watchStatSchema = new Schema(
  {
    day: { type: String, required: true }, // YYYY-MM-DD (server local time)
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    titleId: { type: Schema.Types.ObjectId, ref: 'Title', required: true },
    seconds: { type: Number, default: 0 },
  },
  { versionKey: false },
);
watchStatSchema.index({ day: 1, profileId: 1, titleId: 1 }, { unique: true });
watchStatSchema.index({ titleId: 1, day: -1 });

export const WatchStat = model('WatchStat', watchStatSchema);
export const WatchProgress = model('WatchProgress', watchProgressSchema);
export const MyList = model('MyList', myListSchema);
export const Rating = model('Rating', ratingSchema);
export const Notification = model('Notification', notificationSchema);
