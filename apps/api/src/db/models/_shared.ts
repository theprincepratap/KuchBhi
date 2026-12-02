import { Schema } from 'mongoose';

export const MATURITIES = ['KIDS', 'TEEN', 'ADULT_GENERAL', 'ADULT_18_PLUS'] as const;
export const TITLE_KINDS = ['MOVIE', 'SERIES', 'LIVE', 'SHORT'] as const;
export const LICENSES = [
  'OWNED',
  'LICENSED',
  'PUBLIC_DOMAIN',
  'OPEN_LICENSE',
  'METADATA_ONLY',
  'PENDING',
] as const;

/** Common schema options: timestamps, no __v, `id` string in JSON output. */
export const baseOptions = {
  timestamps: true,
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      return ret;
    },
  },
} as const;

/** Technical details of a playable file or stream, read by ffprobe or a provider. */
export const mediaSchema = new Schema(
  {
    provider: { type: String, required: true }, // e.g. "local-library", "youtube", "internet-archive"
    ref: { type: String, required: true }, // file path relative to the library root, video id, etc.
    license: { type: String, enum: LICENSES, required: true },
    container: String,
    durationSec: Number,
    width: Number,
    height: Number,
    videoCodec: String,
    audioTracks: [{ _id: false, lang: String, label: String, codec: String, channels: Number }],
    subtitles: [{ _id: false, lang: String, label: String, ref: String }],
    sizeBytes: Number,
    /** Local files: size + mtime, so unchanged files aren't probed again. */
    probeKey: String,
  },
  { _id: false },
);
