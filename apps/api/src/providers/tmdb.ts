import type { ProviderInfo } from '@kuchbhi/types';
import { genres as genreSeed } from '../db/seed/data';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import {
  BaseProvider,
  type Kind,
  type Page,
  type ProviderDetails,
  type ProviderEpisode,
  type ProviderTitle,
} from './types';

const IMG = 'https://image.tmdb.org/t/p';
const img = (path: string | null | undefined, size: string) =>
  path ? `${IMG}/${size}${path}` : null;

/** TMDB genre id → our genre slug (first match wins). */
const GENRE_BY_TMDB = new Map<number, string>();
for (const g of genreSeed)
  for (const id of g.tmdbIds) if (!GENRE_BY_TMDB.has(id)) GENRE_BY_TMDB.set(id, g.slug);

type Discover = { kind: Kind; params: Record<string, string> };

/**
 * TMDB's include_adult=false misses many erotic titles (they're not flagged adult), so every
 * non-kids discover query also excludes these keywords: softcore, erotic, unsimulated sex,
 * sexploitation (both spellings), erotic thriller / comedy / romance / vignettes.
 */
export const EXCLUDED_KEYWORDS = '155477|256466|282903|10053|335048|207767|302868|298666|155691';
/** How each home-screen category maps to TMDB discover. Missing = not a TMDB category. */
const CATEGORY_DISCOVER: Record<string, Discover[]> = {
  movies: [{ kind: 'movie', params: { sort_by: 'popularity.desc', 'vote_count.gte': '50' } }],
  // Soap + Reality only: "Drama" pulls in erotic OTT web series that TMDB doesn't flag.
  'tv-serials': [
    {
      kind: 'tv',
      params: { with_origin_country: 'IN', with_genres: '10766|10764', sort_by: 'popularity.desc' },
    },
  ],
  'web-series': [
    {
      kind: 'tv',
      params: {
        sort_by: 'popularity.desc',
        'vote_count.gte': '50',
        without_genres: '10766|10767|10763',
      },
    },
  ],
  anime: [
    {
      kind: 'tv',
      params: { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' },
    },
    {
      kind: 'movie',
      params: { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' },
    },
  ],
  'k-drama': [
    {
      kind: 'tv',
      params: { with_original_language: 'ko', with_genres: '18', sort_by: 'popularity.desc' },
    },
  ],
  documentaries: [
    {
      kind: 'movie',
      params: { with_genres: '99', sort_by: 'popularity.desc', 'vote_count.gte': '20' },
    },
  ],
  'stand-up': [{ kind: 'movie', params: { with_keywords: '9716', sort_by: 'popularity.desc' } }],
  music: [{ kind: 'movie', params: { with_genres: '10402', sort_by: 'popularity.desc' } }],
  kids: [
    {
      kind: 'movie',
      params: {
        with_genres: '10751|16',
        certification_country: 'US',
        'certification.lte': 'G',
        sort_by: 'popularity.desc',
      },
    },
    { kind: 'tv', params: { with_genres: '10762', sort_by: 'popularity.desc' } },
  ],
  // TMDB ignores with_runtime on discover; the "short film" keyword works.
  'short-films': [
    { kind: 'movie', params: { with_keywords: '263548', sort_by: 'popularity.desc' } },
  ],
  regional: [
    {
      kind: 'movie',
      params: {
        with_original_language: 'ta|te|ml|kn|mr|bn|pa',
        sort_by: 'popularity.desc',
        'vote_count.gte': '10',
      },
    },
  ],
};
const KIDS_ONLY: Discover[] = CATEGORY_DISCOVER.kids!;

interface TmdbListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  original_language?: string;
  vote_average?: number;
  popularity?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  adult?: boolean;
}

export class TmdbProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'tmdb',
    name: 'TMDB',
    license: 'METADATA_ONLY',
    licenseNotes:
      'TMDB API terms: metadata and artwork with attribution, no video. Uses your own API token.',
    capabilities: ['search', 'trending', 'category', 'details'],
    enabled: true,
  };

  constructor(
    private token: string,
    private cache: Cache,
    private base = 'https://api.tmdb.org/3',
    private fetchImpl?: typeof fetch,
  ) {
    super();
  }

  private get<T>(
    path: string,
    params: Record<string, string> = {},
    ttl: number = TTL.details,
  ): Promise<T> {
    const qs = new URLSearchParams({ include_adult: 'false', ...params });
    const url = `${this.base}${path}?${qs}`;
    return this.cache.wrap(`tmdb:${path}?${qs}`, ttl, () =>
      httpJson<T>(url, {
        headers: { authorization: `Bearer ${this.token}` },
        fetchImpl: this.fetchImpl,
      }),
    );
  }

  private normalize(r: TmdbListItem, kind?: Kind): ProviderTitle | null {
    const k: Kind | undefined =
      kind ?? (r.media_type === 'movie' || r.media_type === 'tv' ? r.media_type : undefined);
    if (!k || r.adult) return null;
    const date = k === 'movie' ? r.release_date : r.first_air_date;
    return {
      provider: 'tmdb',
      providerId: `${k}:${r.id}`,
      kind: k === 'movie' ? 'MOVIE' : 'SERIES',
      name: (k === 'movie' ? r.title : r.name) ?? '',
      originalName: k === 'movie' ? r.original_title : r.original_name,
      overview: r.overview ?? '',
      year: date ? Number(date.slice(0, 4)) || null : null,
      languages: r.original_language ? [r.original_language] : [],
      genres: [
        ...new Set(
          (r.genre_ids ?? []).map((id) => GENRE_BY_TMDB.get(id)).filter((g): g is string => !!g),
        ),
      ],
      rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
      images: { poster: img(r.poster_path, 'w500'), backdrop: img(r.backdrop_path, 'w1280') },
      externalIds: { tmdb: r.id },
      popularity: r.popularity,
    };
  }

  private page(
    res: { results: TmdbListItem[]; page: number; total_pages: number },
    kind?: Kind,
  ): Page<ProviderTitle> {
    return {
      items: res.results.map((r) => this.normalize(r, kind)).filter((t): t is ProviderTitle => !!t),
      page: res.page,
      totalPages: Math.min(res.total_pages, 500),
    };
  }

  override async search(query: string, opts: { kind?: Kind; year?: number; page?: number } = {}) {
    const params: Record<string, string> = { query, page: String(opts.page ?? 1) };
    if (opts.kind && opts.year)
      params[opts.kind === 'movie' ? 'year' : 'first_air_date_year'] = String(opts.year);
    const path = opts.kind ? `/search/${opts.kind}` : '/search/multi';
    return this.page(await this.get(path, params, TTL.search), opts.kind);
  }

  override async getTrending(opts: { kind?: Kind; region?: string; page?: number } = {}) {
    const path = `/trending/${opts.kind ?? 'all'}/week`;
    return this.page(
      await this.get(
        path,
        { page: String(opts.page ?? 1), region: opts.region ?? 'IN' },
        TTL.trending,
      ),
      opts.kind,
    );
  }

  /** Discover titles for a category. Kids-only viewers always get the kids query. */
  override async getByCategory(
    slug: string,
    opts: { page?: number; languages?: string[]; kidsOnly?: boolean } = {},
  ) {
    const queries = opts.kidsOnly ? KIDS_ONLY : CATEGORY_DISCOVER[slug];
    if (!queries) return { items: [], page: 1, totalPages: 0 };
    const pages = await Promise.all(
      queries.map((q) =>
        this.get<{ results: TmdbListItem[]; page: number; total_pages: number }>(
          `/discover/${q.kind}`,
          {
            ...q.params,
            ...(opts.kidsOnly || slug === 'kids' ? {} : { without_keywords: EXCLUDED_KEYWORDS }),
            page: String(opts.page ?? 1),
            watch_region: 'IN',
          },
          TTL.trending,
        ).then((r) => this.page(r, q.kind)),
      ),
    );
    // Interleave movie and TV results.
    const items: ProviderTitle[] = [];
    const max = Math.max(...pages.map((p) => p.items.length));
    for (let i = 0; i < max; i++) for (const p of pages) if (p.items[i]) items.push(p.items[i]!);
    return { items, page: opts.page ?? 1, totalPages: Math.max(...pages.map((p) => p.totalPages)) };
  }

  /** `id` is "movie:603" or "tv:1399". */
  override async getDetails(id: string): Promise<ProviderDetails> {
    const [kind, num] = id.split(':') as [Kind, string];
    const append =
      kind === 'movie'
        ? 'release_dates,credits,videos,external_ids,images'
        : 'content_ratings,credits,videos,external_ids,images';
    const d = await this.get<Record<string, unknown> & TmdbListItem>(`/${kind}/${num}`, {
      append_to_response: append,
      include_image_language: 'en,hi,null',
    });
    const base = this.normalize(
      { ...d, genre_ids: (d.genres as { id: number }[] | undefined)?.map((g) => g.id) },
      kind,
    )!;
    const videos = (
      (d.videos as { results?: { site: string; type: string; key: string; official?: boolean }[] })
        ?.results ?? []
    ).filter((v) => v.site === 'YouTube');
    const trailer =
      videos.find((v) => v.type === 'Trailer' && v.official) ??
      videos.find((v) => v.type === 'Trailer') ??
      videos.find((v) => v.type === 'Teaser');
    const credits =
      (
        d.credits as {
          cast?: { id: number; name: string; character?: string; profile_path?: string | null }[];
        }
      )?.cast ?? [];
    const ext = (d.external_ids as { imdb_id?: string | null }) ?? {};
    const logos = (
      (d.images as { logos?: { file_path: string; iso_639_1: string | null }[] })?.logos ?? []
    ).sort((a, b) => Number(b.iso_639_1 === 'en') - Number(a.iso_639_1 === 'en'));
    const runtime =
      kind === 'movie'
        ? (d.runtime as number | null)
        : ((d.episode_run_time as number[] | undefined)?.[0] ?? null);
    const seasons =
      kind === 'tv'
        ? (
            (d.seasons as {
              season_number: number;
              name: string;
              episode_count: number;
              poster_path: string | null;
            }[]) ?? []
          )
            .filter((s) => s.season_number > 0)
            .map((s) => ({
              number: s.season_number,
              name: s.name,
              episodeCount: s.episode_count,
              posterUrl: img(s.poster_path, 'w342'),
            }))
        : [];
    return {
      ...base,
      tagline: (d.tagline as string) || undefined,
      runtimeMinutes: runtime || null,
      languages: [
        ...new Set([
          ...(base.languages ?? []),
          ...((d.spoken_languages as { iso_639_1: string }[]) ?? []).map((l) => l.iso_639_1),
        ]),
      ],
      certification: certificationOf(kind, d),
      images: { ...base.images, logo: img(logos[0]?.file_path, 'w500') },
      trailer: trailer ? { provider: 'youtube', ref: trailer.key } : null,
      externalIds: { tmdb: Number(num), ...(ext.imdb_id ? { imdb: ext.imdb_id } : {}) },
      cast: credits.slice(0, 15).map((c) => ({
        name: c.name,
        character: c.character || null,
        photoUrl: img(c.profile_path, 'w185'),
        tmdbId: c.id,
      })),
      seasons,
    };
  }

  /** `id` is "tv:1399". */
  override async getEpisodes(id: string, season: number): Promise<ProviderEpisode[]> {
    const num = id.split(':')[1];
    const s = await this.get<{
      episodes: {
        episode_number: number;
        name: string;
        overview: string;
        runtime: number | null;
        still_path: string | null;
        air_date: string | null;
      }[];
    }>(`/tv/${num}/season/${season}`);
    return s.episodes.map((e) => ({
      season,
      number: e.episode_number,
      name: e.name,
      overview: e.overview,
      runtimeMinutes: e.runtime,
      stillUrl: img(e.still_path, 'w300'),
      airDate: e.air_date,
    }));
  }
}

/** Prefer the Indian certification, then US. */
function certificationOf(kind: Kind, d: Record<string, unknown>): string | null {
  if (kind === 'movie') {
    const results =
      (
        d.release_dates as {
          results?: { iso_3166_1: string; release_dates: { certification: string }[] }[];
        }
      )?.results ?? [];
    for (const country of ['IN', 'US']) {
      const cert = results
        .find((r) => r.iso_3166_1 === country)
        ?.release_dates.find((x) => x.certification)?.certification;
      if (cert) return cert;
    }
    return null;
  }
  const results =
    (d.content_ratings as { results?: { iso_3166_1: string; rating: string }[] })?.results ?? [];
  return (
    results.find((r) => r.iso_3166_1 === 'IN')?.rating ||
    results.find((r) => r.iso_3166_1 === 'US')?.rating ||
    null
  );
}
