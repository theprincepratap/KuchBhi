import { model, Schema } from 'mongoose';
import { baseOptions, LICENSES } from './_shared';

/** Provider health and sync status, shown on the admin page. */
const providerStatusSchema = new Schema(
  {
    providerId: { type: String, required: true },
    name: { type: String, required: true },
    license: { type: String, enum: LICENSES, required: true },
    enabled: { type: Boolean, default: true },
    lastSyncAt: Date,
    lastSuccessAt: Date,
    lastError: String,
    itemsSynced: { type: Number, default: 0 },
  },
  baseOptions,
);
providerStatusSchema.index({ providerId: 1 }, { unique: true });

/** A problem a viewer flags on a title (broken file, wrong subtitles, wrong rating…). */
const reportSchema = new Schema(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'Profile', required: true },
    titleId: { type: Schema.Types.ObjectId, ref: 'Title', required: true },
    reason: {
      type: String,
      enum: ['BROKEN', 'WRONG_INFO', 'WRONG_RATING', 'SUBTITLES', 'OTHER'],
      required: true,
    },
    note: { type: String, maxlength: 500 },
    status: { type: String, enum: ['OPEN', 'RESOLVED', 'DISMISSED'], default: 'OPEN' },
  },
  baseOptions,
);
reportSchema.index({ status: 1, createdAt: -1 });

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true }, // e.g. "invite.create", "profile.adult.enable"
    target: String,
    meta: Schema.Types.Mixed,
  },
  { ...baseOptions, timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

export const ProviderStatus = model('ProviderStatus', providerStatusSchema);
export const Report = model('Report', reportSchema);
export const AuditLog = model('AuditLog', auditLogSchema);
