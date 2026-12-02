import type { LiveEvent, ProviderInfo, StreamSource, TitleKind } from '@kuchbhi/types';

export interface Page<T> {
  items: T[];
  page: number;
  totalPages: number;
}

/** A title as a provider describes it, before it's stored. Genres are our genre slugs. */
export interface ProviderTitle {
  provider: string;
  providerId: string;
  kind: TitleKind;
  name: string;
  originalName?: string;
  overview: string;
  tagline?: string;
  year: number | null;
  runtimeMinutes?: number | null;
  languages: string[];
  genres: string[];
  rating: number | null;
  /** Provider's own adult flag. Adult results are always dropped by metadata providers. */
  adult?: boolean;
  /** Age certification if known, e.g. "U", "UA", "A", "PG-13", "TV-MA". */
  certification?: string | null;
  images: { poster: string | null; backdrop: string | null; logo?: string | null };
  trailer?: { provider: 'youtube'; ref: string } | null;
  externalIds: { tmdb?: number; imdb?: string; anilist?: number; mal?: number; archive?: string };
  popularity?: number;
}

export interface ProviderEpisode {
  season: number;
  number: number;
  name: string;
  overview: string;
  runtimeMinutes: number | null;
  stillUrl: string | null;
  airDate: string | null;
}

export interface ProviderDetails extends ProviderTitle {
  cast: { name: string; character: string | null; photoUrl: string | null; tmdbId?: number }[];
  seasons: { number: number; name: string; episodeCount: number; posterUrl: string | null }[];
  ratings?: { imdb?: number | null; rottenTomatoes?: number | null; metacritic?: number | null };
}

/** A playable file or stream a provider resolved, ready to store as Title.media. */
export interface ProviderMedia {
  provider: string;
  ref: string;
  url?: string;
  container?: string;
  durationSec?: number;
  height?: number;
  sizeBytes?: number;
}

export type Kind = 'movie' | 'tv';

/**
 * Common contract for every content source. Adapters implement only the capabilities in
 * `info.capabilities`; the base class throws NotSupportedError for the rest.
 */
export interface ContentProvider {
  readonly info: ProviderInfo;
  search(
    query: string,
    opts?: { kind?: Kind; year?: number; page?: number },
  ): Promise<Page<ProviderTitle>>;
  getTrending(opts?: { kind?: Kind; region?: string; page?: number }): Promise<Page<ProviderTitle>>;
  getByCategory(
    categorySlug: string,
    opts?: { page?: number; languages?: string[]; kidsOnly?: boolean },
  ): Promise<Page<ProviderTitle>>;
  getDetails(id: string, opts?: { kind?: Kind }): Promise<ProviderDetails>;
  getEpisodes(id: string, season: number): Promise<ProviderEpisode[]>;
  getStreamSource(
    ref: string,
    opts?: { episode?: { season: number; number: number } },
  ): Promise<StreamSource>;
  getLive(opts?: { sport?: string }): Promise<LiveEvent[]>;
}

export class NotSupportedError extends Error {
  constructor(provider: string, op: string) {
    super(`Provider "${provider}" does not support ${op}`);
    this.name = 'NotSupportedError';
  }
}

export abstract class BaseProvider implements ContentProvider {
  abstract readonly info: ProviderInfo;
  private no(op: string): never {
    throw new NotSupportedError(this.info.id, op);
  }
  async search(
    _q: string,
    _o?: { kind?: Kind; year?: number; page?: number },
  ): Promise<Page<ProviderTitle>> {
    return this.no('search');
  }
  async getTrending(_o?: {
    kind?: Kind;
    region?: string;
    page?: number;
  }): Promise<Page<ProviderTitle>> {
    return this.no('getTrending');
  }
  async getByCategory(
    _c: string,
    _o?: { page?: number; languages?: string[]; kidsOnly?: boolean },
  ): Promise<Page<ProviderTitle>> {
    return this.no('getByCategory');
  }
  async getDetails(_id: string, _o?: { kind?: Kind }): Promise<ProviderDetails> {
    return this.no('getDetails');
  }
  async getEpisodes(_id: string, _season: number): Promise<ProviderEpisode[]> {
    return this.no('getEpisodes');
  }
  async getStreamSource(
    _ref: string,
    _o?: { episode?: { season: number; number: number } },
  ): Promise<StreamSource> {
    return this.no('getStreamSource');
  }
  async getLive(_o?: { sport?: string }): Promise<LiveEvent[]> {
    return this.no('getLive');
  }
}
