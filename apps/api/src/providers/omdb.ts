import type { ProviderInfo } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import { BaseProvider } from './types';

export interface OmdbRatings {
  imdb: number | null;
  imdbVotes: number | null;
  rottenTomatoes: number | null;
  metacritic: number | null;
  awards: string | null;
  rated: string | null;
}

/** OMDb: IMDb / Rotten Tomatoes / Metacritic ratings by IMDb id. 1,000 requests/day on the free key. */
export class OmdbProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'omdb',
    name: 'OMDb',
    license: 'METADATA_ONLY',
    licenseNotes: 'OMDb API (CC BY-NC 4.0 data): ratings and awards only. Uses your own key.',
    capabilities: ['details'],
    enabled: true,
  };

  constructor(
    private apiKey: string,
    private cache: Cache,
    private fetchImpl?: typeof fetch,
  ) {
    super();
  }

  async ratings(imdbId: string): Promise<OmdbRatings | null> {
    if (!/^tt\d+$/.test(imdbId)) return null;
    const d = await this.cache.wrap(`omdb:${imdbId}`, TTL.details * 7, () =>
      httpJson<Record<string, unknown>>(
        `https://www.omdbapi.com/?i=${imdbId}&apikey=${this.apiKey}`,
        { fetchImpl: this.fetchImpl },
      ),
    );
    if (d.Response !== 'True') return null;
    const list = (d.Ratings as { Source: string; Value: string }[]) ?? [];
    const num = (v: unknown) => {
      const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
      return Number.isFinite(n) && String(v) !== 'N/A' && n > 0 ? n : null;
    };
    return {
      imdb: num(d.imdbRating),
      imdbVotes: num(d.imdbVotes),
      rottenTomatoes: num(list.find((r) => r.Source === 'Rotten Tomatoes')?.Value),
      metacritic: num(d.Metascore),
      awards: d.Awards && d.Awards !== 'N/A' ? String(d.Awards) : null,
      rated: d.Rated && d.Rated !== 'N/A' ? String(d.Rated) : null,
    };
  }
}
