import type { ProviderInfo } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import {
  BaseProvider,
  type Kind,
  type Page,
  type ProviderDetails,
  type ProviderTitle,
} from './types';

const ENDPOINT = 'https://graphql.anilist.co';

const FIELDS = `id idMal title { romaji english native } format seasonYear episodes duration genres averageScore popularity
  isAdult description(asHtml: false) coverImage { extraLarge } bannerImage
  trailer { id site } countryOfOrigin`;

interface AniMedia {
  id: number;
  idMal: number | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  format: string | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  genres: string[];
  averageScore: number | null;
  popularity: number | null;
  isAdult: boolean;
  description: string | null;
  coverImage: { extraLarge: string | null };
  bannerImage: string | null;
  trailer: { id: string; site: string } | null;
  countryOfOrigin: string | null;
  characters?: {
    edges: { role: string; node: { name: { full: string }; image: { medium: string | null } } }[];
  };
}

const GENRE_MAP: Record<string, string> = {
  Action: 'action',
  Adventure: 'adventure',
  Comedy: 'comedy',
  Drama: 'drama',
  Fantasy: 'fantasy',
  Horror: 'horror',
  Music: 'music',
  Mystery: 'mystery',
  Romance: 'romance',
  'Sci-Fi': 'sci-fi',
  Thriller: 'thriller',
  Sports: 'sports',
};

/** AniList: anime metadata (no key). Adult (hentai) entries are always excluded. */
export class AniListProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'anilist',
    name: 'AniList',
    license: 'METADATA_ONLY',
    licenseNotes: 'AniList API: free for non-commercial use, metadata and artwork only.',
    capabilities: ['search', 'trending', 'details'],
    enabled: true,
  };

  constructor(
    private cache: Cache,
    private fetchImpl?: typeof fetch,
  ) {
    super();
  }

  private query<T>(query: string, variables: Record<string, unknown>, ttl: number): Promise<T> {
    return this.cache.wrap(
      `anilist:${JSON.stringify([query.length, variables])}:${hash(query)}`,
      ttl,
      async () => {
        const res = await httpJson<{ data: T; errors?: { message: string }[] }>(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables }),
          fetchImpl: this.fetchImpl,
        });
        if (res.errors?.length) throw new Error(`AniList: ${res.errors[0]!.message}`);
        return res.data;
      },
    );
  }

  private normalize(m: AniMedia): ProviderTitle | null {
    if (m.isAdult) return null;
    const movie = m.format === 'MOVIE';
    return {
      provider: 'anilist',
      providerId: String(m.id),
      kind: movie ? 'MOVIE' : 'SERIES',
      name: m.title.english || m.title.romaji || m.title.native || '',
      originalName: m.title.native ?? m.title.romaji ?? undefined,
      overview: stripHtml(m.description),
      year: m.seasonYear,
      runtimeMinutes: m.duration,
      languages: [m.countryOfOrigin === 'CN' ? 'zh' : m.countryOfOrigin === 'KR' ? 'ko' : 'ja'],
      genres: [
        ...new Set([
          'animation',
          ...m.genres.map((g) => GENRE_MAP[g]).filter((g): g is string => !!g),
        ]),
      ],
      rating: m.averageScore ? m.averageScore / 10 : null,
      images: { poster: m.coverImage.extraLarge, backdrop: m.bannerImage },
      trailer: m.trailer?.site === 'youtube' ? { provider: 'youtube', ref: m.trailer.id } : null,
      externalIds: { anilist: m.id, ...(m.idMal ? { mal: m.idMal } : {}) },
      popularity: m.popularity ?? undefined,
    };
  }

  override async search(
    q: string,
    opts: { kind?: Kind; year?: number; page?: number } = {},
  ): Promise<Page<ProviderTitle>> {
    const data = await this.query<{
      Page: { pageInfo: { currentPage: number; lastPage: number }; media: AniMedia[] };
    }>(
      `query($s:String,$p:Int,$f:[MediaFormat]){Page(page:$p,perPage:20){pageInfo{currentPage lastPage}
        media(search:$s,type:ANIME,isAdult:false,format_in:$f,sort:[SEARCH_MATCH,POPULARITY_DESC]){${FIELDS}}}}`,
      {
        s: q,
        p: opts.page ?? 1,
        f:
          opts.kind === 'movie'
            ? ['MOVIE']
            : opts.kind === 'tv'
              ? ['TV', 'TV_SHORT', 'ONA', 'OVA']
              : undefined,
      },
      TTL.search,
    );
    return {
      items: data.Page.media.map((m) => this.normalize(m)).filter((t): t is ProviderTitle => !!t),
      page: data.Page.pageInfo.currentPage,
      totalPages: data.Page.pageInfo.lastPage,
    };
  }

  override async getTrending(opts: { page?: number } = {}): Promise<Page<ProviderTitle>> {
    const data = await this.query<{
      Page: { pageInfo: { currentPage: number; lastPage: number }; media: AniMedia[] };
    }>(
      `query($p:Int){Page(page:$p,perPage:20){pageInfo{currentPage lastPage}
        media(type:ANIME,isAdult:false,sort:TRENDING_DESC){${FIELDS}}}}`,
      { p: opts.page ?? 1 },
      TTL.trending,
    );
    return {
      items: data.Page.media.map((m) => this.normalize(m)).filter((t): t is ProviderTitle => !!t),
      page: data.Page.pageInfo.currentPage,
      totalPages: data.Page.pageInfo.lastPage,
    };
  }

  override async getDetails(id: string): Promise<ProviderDetails> {
    const data = await this.query<{ Media: AniMedia }>(
      `query($id:Int){Media(id:$id,type:ANIME){${FIELDS}
        characters(sort:[ROLE,RELEVANCE],perPage:12){edges{role node{name{full} image{medium}}}}}}`,
      { id: Number(id) },
      TTL.details,
    );
    const base = this.normalize(data.Media);
    if (!base) throw new Error('Adult titles are not available');
    return {
      ...base,
      cast: (data.Media.characters?.edges ?? []).map((e) => ({
        name: e.node.name.full,
        character: e.role,
        photoUrl: e.node.image.medium,
      })),
      seasons:
        base.kind === 'SERIES' && data.Media.episodes
          ? [{ number: 1, name: 'Season 1', episodeCount: data.Media.episodes, posterUrl: null }]
          : [],
    };
  }
}

function stripHtml(s: string | null) {
  return (s ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
