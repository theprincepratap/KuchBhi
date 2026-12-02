import type { LicenseStatus, ProviderInfo } from '@kuchbhi/types';
import type { ContentProvider } from './types';

/** Licenses under which we may serve video to users. */
const STREAMABLE: ReadonlySet<LicenseStatus> = new Set([
  'OWNED',
  'LICENSED',
  'PUBLIC_DOMAIN',
  'OPEN_LICENSE',
]);

/**
 * Holds every configured provider and enforces license rules:
 * - PENDING providers are never enabled.
 * - Only OWNED / LICENSED / PUBLIC_DOMAIN / OPEN_LICENSE providers may answer `getStreamSource`.
 * - METADATA_ONLY providers (TMDB, AniList…) serve catalog data and artwork only.
 */
export class ProviderRegistry {
  private readonly providers = new Map<string, ContentProvider>();

  register(provider: ContentProvider): void {
    const { id, license, capabilities } = provider.info;
    if (license === 'PENDING') return;
    if (capabilities.includes('stream') && !STREAMABLE.has(license)) {
      throw new Error(`Provider "${id}" declares streaming but its license is ${license}`);
    }
    this.providers.set(id, provider);
  }

  get(id: string): ContentProvider | undefined {
    return this.providers.get(id);
  }

  list(): ProviderInfo[] {
    return [...this.providers.values()].map((p) => p.info);
  }

  withCapability(cap: ProviderInfo['capabilities'][number]): ContentProvider[] {
    return [...this.providers.values()].filter(
      (p) => p.info.enabled && p.info.capabilities.includes(cap),
    );
  }

  streamProviders(): ContentProvider[] {
    return this.withCapability('stream').filter((p) => STREAMABLE.has(p.info.license));
  }
}
