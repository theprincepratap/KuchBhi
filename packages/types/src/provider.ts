import { z } from 'zod';

/**
- Every content provider declares how it is allowed to be used.
- The registry refuses to enable a provider whose stream license isn't LICENSED, OWNED, or EMBED_THIRD_PARTY.
 */
export const LicenseStatus = z.enum([
  'OWNED', // content we own / uploaded ourselves
  'LICENSED', // signed distribution agreement
  'PUBLIC_DOMAIN',
  'OPEN_LICENSE', // Creative Commons and similar licenses that allow streaming
  'EMBED_THIRD_PARTY', // third-party iframe embed players (e.g. Zoryva)
  'METADATA_ONLY', // API terms allow metadata/artwork, never streams (e.g. TMDB, AniList)
  'PENDING', // agreement in progress: disabled
]);
export type LicenseStatus = z.infer<typeof LicenseStatus>;

export const ProviderCapability = z.enum([
  'search',
  'trending',
  'category',
  'details',
  'stream',
  'embed',
  'live',
]);
export type ProviderCapability = z.infer<typeof ProviderCapability>;

export const ProviderInfo = z.object({
  id: z.string(),
  name: z.string(),
  license: LicenseStatus,
  licenseNotes: z.string(),
  capabilities: z.array(ProviderCapability),
  enabled: z.boolean(),
});
export type ProviderInfo = z.infer<typeof ProviderInfo>;