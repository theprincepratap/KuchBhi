import type { LicenseStatus, ProviderInfo } from '@kuchbhi/types';
import { BaseProvider } from './types';

export class PeachifyProvider extends BaseProvider {
  readonly info: ProviderInfo;

  constructor(license: Extract<LicenseStatus, 'OWNED' | 'LICENSED' | 'PENDING'>) {
    super();
    this.info = {
      id: 'peachify',
      name: 'Peachify',
      license,
      licenseNotes: 'Operator-confirmed authorization is required to embed movie streams.',
      capabilities: ['stream'],
      enabled: license !== 'PENDING',
    };
  }

  embedUrl(tmdbId: number): string {
    if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) {
      throw new RangeError('TMDB movie ID must be a positive safe integer');
    }
    return `https://peachify.pro/embed/movie/${tmdbId}`;
  }
}
