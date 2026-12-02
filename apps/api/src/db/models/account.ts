import { type Document, type InferSchemaType, model, Schema, type Types } from 'mongoose';
import { baseOptions } from './_shared';

export const MAX_PROFILES_PER_USER = 5;

const userSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['ADMIN', 'MEMBER'], default: 'MEMBER' },
    /** Set by the admin when inviting someone they know is 18+. Required for the 18+ section. */
    adultConfirmed: { type: Boolean, default: false },
    /** Account PIN: needed to leave a Kids profile and to change parental controls. */
    accountPinHash: { type: String, select: false },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    disabled: { type: Boolean, default: false },
    lastLoginAt: Date,
  },
  baseOptions,
);
userSchema.index({ email: 1 }, { unique: true });

const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 30 },
    avatar: { type: String, default: 'avatar-1' },
    isKids: { type: Boolean, default: false },
    /** Parental control for non-Kids profiles, e.g. a teenager capped at TEEN. null = no cap. */
    maxMaturity: {
      type: String,
      enum: ['KIDS', 'TEEN', 'ADULT_GENERAL', 'ADULT_18_PLUS', null],
      default: null,
    },
    /** Optional PIN to open this profile. */
    pinHash: { type: String, select: false },
    /** 18+ section: off by default, enabled only by the account owner, with its own PIN. */
    adultEnabled: { type: Boolean, default: false },
    adultPinHash: { type: String, select: false },
    /** When false (default), 18+ viewing is kept out of history, Continue Watching and recommendations. */
    adultKeepHistory: { type: Boolean, default: false },
    preferences: {
      categories: { type: [String], default: [] },
      languages: { type: [String], default: [] },
      genres: { type: [String], default: [] },
      subtitleLang: { type: String, default: null },
      audioLang: { type: String, default: null },
      autoplayNext: { type: Boolean, default: true },
      autoplayPreviews: { type: Boolean, default: true },
    },
    onboarded: { type: Boolean, default: false },
    /** Last searches on this profile (most recent first). Not recorded while 18+ is unlocked. */
    recentSearches: { type: [String], default: [] },
  },
  baseOptions,
);
profileSchema.index({ userId: 1, name: 1 }, { unique: true });
profileSchema.pre('validate', function () {
  const doc = this as unknown as Document;
  if (doc.get('isKids') && doc.get('adultEnabled')) {
    doc.invalidate('adultEnabled', 'Kids profiles cannot enable the 18+ section');
  }
});

const inviteSchema = new Schema(
  {
    codeHash: { type: String, required: true },
    email: { type: String, lowercase: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    adultConfirmed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
    usedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    usedAt: Date,
  },
  baseOptions,
);
inviteSchema.index({ codeHash: 1 }, { unique: true });

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile' },
    /** Set while the 18+ section is unlocked; cleared on profile switch. */
    adultUnlockedUntil: Date,
    device: { name: String, userAgent: String, ip: String },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  baseOptions,
);
sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB removes expired sessions

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
export type ProfileDoc = InferSchemaType<typeof profileSchema> & { _id: Types.ObjectId };

export const User = model('User', userSchema);
export const Profile = model('Profile', profileSchema);
export const Invite = model('Invite', inviteSchema);
export const Session = model('Session', sessionSchema);
