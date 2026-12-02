import type { ProviderInfo, StreamSource } from '@kuchbhi/types';
import { localFileUrl, STREAM_TTL_MS } from '../stream/urls';
import { BaseProvider } from './types';

/** Your own files under MEDIA_ROOT. Playback URLs are signed and expire (served in Step 6). */
export class LocalLibraryProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'local-library',
    name: 'Media library',
    license: 'OWNED',
    licenseNotes: 'Files you put in your own media folder.',
    capabilities: ['stream'],
    enabled: true,
  };

  constructor(
    public readonly root: string,
    private appUrl: string,
  ) {
    super();
  }

  override async getStreamSource(ref: string): Promise<StreamSource> {
    const ext = ref.split('.').pop()?.toLowerCase();
    return {
      url: `${this.appUrl}${localFileUrl(ref)}`,
      protocol: ext === 'm3u8' ? 'HLS' : 'MP4',
      expiresAt: new Date(Date.now() + STREAM_TTL_MS).toISOString(),
      drm: null,
      subtitles: [],
    };
  }
}
