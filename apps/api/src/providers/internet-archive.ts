import type { ProviderInfo, StreamSource } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import { BaseProvider, type ProviderMedia } from './types';

/**
 * Internet Archive: streams public-domain and Creative Commons films straight from
 * archive.org (MP4 with HTTP range support). Items without an explicit public-domain or CC
 * license URL are ignored, so unlicensed uploads are never used.
 */
export class InternetArchiveProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'internet-archive',
    name: 'Internet Archive',
    license: 'PUBLIC_DOMAIN',
    licenseNotes:
      'Only items whose licenseurl is a public-domain mark or a Creative Commons license.',
    capabilities: ['stream'],
    enabled: true,
  };

  constructor(
    private cache: Cache,
    private fetchImpl?: typeof fetch,
  ) {
    super();
  }

  static isOpenLicense(url: string | undefined | null): 'PUBLIC_DOMAIN' | 'OPEN_LICENSE' | null {
    if (!url) return null;
    if (/publicdomain/i.test(url)) return 'PUBLIC_DOMAIN';
    if (/creativecommons\.org\/licenses\//i.test(url)) return 'OPEN_LICENSE';
    return null;
  }

  /** Find the best licensed, browser-playable MP4 for a film. */
  async findFilm(
    name: string,
    year: number | null,
    runtimeMinutes?: number | null,
  ): Promise<
    (ProviderMedia & { license: 'PUBLIC_DOMAIN' | 'OPEN_LICENSE'; identifier: string }) | null
  > {
    const q = [
      `title:(${name.replace(/[^\p{L}\p{N} ]/gu, ' ')})`,
      'mediatype:movies',
      year ? `year:${year}` : '',
    ]
      .filter(Boolean)
      .join(' AND ');
    const params = new URLSearchParams({
      q,
      rows: '8',
      output: 'json',
      'sort[]': 'downloads desc',
    });
    for (const f of ['identifier', 'title', 'licenseurl', 'year', 'language'])
      params.append('fl[]', f);
    const res = await this.cache.wrap(`ia:search:${q}`, TTL.search, () =>
      httpJson<{
        response: {
          docs: {
            identifier: string;
            title: string;
            licenseurl?: string;
            language?: string | string[];
          }[];
        };
      }>(`https://archive.org/advancedsearch.php?${params}`, {
        fetchImpl: this.fetchImpl,
        timeoutMs: 15_000,
      }),
    );
    // Prefer English or language-neutral copies (silent films often have local title cards),
    // keeping the download-count order otherwise.
    const docs = [...res.response.docs].sort((a, b) => langRank(a.language) - langRank(b.language));
    for (const doc of docs) {
      const license = InternetArchiveProvider.isOpenLicense(doc.licenseurl);
      if (!license) continue;
      const file = await this.bestFile(doc.identifier, runtimeMinutes);
      if (file) return { ...file, license, identifier: doc.identifier };
    }
    return null;
  }

  async bestFile(
    identifier: string,
    runtimeMinutes?: number | null,
  ): Promise<ProviderMedia | null> {
    const meta = await this.cache.wrap(`ia:meta:${identifier}`, TTL.details, () =>
      httpJson<{
        metadata?: { licenseurl?: string };
        files?: {
          name: string;
          format?: string;
          length?: string;
          height?: string;
          size?: string;
        }[];
      }>(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
        fetchImpl: this.fetchImpl,
        timeoutMs: 15_000,
      }),
    );
    if (!InternetArchiveProvider.isOpenLicense(meta.metadata?.licenseurl)) return null;
    const expected = runtimeMinutes ? runtimeMinutes * 60 : null;
    const candidates = (meta.files ?? [])
      .filter((f) => f.name.toLowerCase().endsWith('.mp4') && /h\.264|mpeg4/i.test(f.format ?? ''))
      .map((f) => ({
        ...f,
        len: Number(f.length) || 0,
        h: Number(f.height) || 0,
        bytes: Number(f.size) || 0,
      }))
      // The main feature, not a trailer or one DVD chapter.
      .filter((f) => (expected ? Math.abs(f.len - expected) / expected < 0.2 : f.len > 60))
      .sort((a, b) => scoreHeight(b.h) - scoreHeight(a.h) || b.len - a.len);
    const best = candidates[0];
    if (!best) return null;
    return {
      provider: this.info.id,
      ref: `${identifier}/${best.name}`,
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(best.name)}`,
      container: 'mp4',
      durationSec: Math.round(best.len),
      height: best.h || undefined,
      sizeBytes: best.bytes || undefined,
    };
  }

  /** `ref` is "identifier/file.mp4". Archive.org URLs are public and don't expire. */
  override async getStreamSource(ref: string): Promise<StreamSource> {
    const [identifier, ...rest] = ref.split('/');
    return {
      url: `https://archive.org/download/${encodeURIComponent(identifier!)}/${rest.map(encodeURIComponent).join('/')}`,
      protocol: 'MP4',
      expiresAt: null,
      drm: null,
      subtitles: [],
    };
  }
}

function langRank(lang: string | string[] | undefined): number {
  const l = (Array.isArray(lang) ? lang : lang ? [lang] : []).map((x) => x.toLowerCase());
  if (!l.length) return 1;
  return l.some((x) => ['eng', 'english', 'en', 'hin', 'hindi', 'hi'].includes(x)) ? 0 : 2;
}

/** Prefer 1080p, then 720p, then lower; avoid odd >1080 masters that browsers struggle with. */
function scoreHeight(h: number) {
  if (h > 1080) return 900;
  return h;
}
