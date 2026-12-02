/** What the API returns for a title. Never includes file paths or internal sync details. */

type Media =
  | {
      provider?: string;
      durationSec?: number | null;
      height?: number | null;
      audioTracks?: { lang?: string | null; label?: string | null }[];
      subtitles?: { lang?: string | null; label?: string | null }[];
    }
  | null
  | undefined;

function mediaSummary(m: Media) {
  if (!m) return null;
  return {
    source: m.provider ?? null,
    durationSec: m.durationSec ?? null,
    quality: qualityLabel(m.height),
    audio: (m.audioTracks ?? []).map((a) => a.lang ?? a.label ?? 'und'),
    subtitles: (m.subtitles ?? []).map((s) => s.lang ?? s.label ?? 'und'),
  };
}

export function qualityLabel(h: number | null | undefined): string | null {
  if (!h) return null;
  if (h >= 2000) return '4K';
  if (h >= 1000) return '1080p';
  if (h >= 700) return '720p';
  if (h >= 470) return '480p';
  return 'SD';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

export function titleCard(t: Doc) {
  const playable =
    Boolean(t.media) ||
    (t.seasons ?? []).some((s: Doc) => (s.episodes ?? []).some((e: Doc) => e.media));
  return {
    id: String(t._id),
    slug: t.slug,
    kind: t.kind,
    name: t.name,
    year: t.year ?? null,
    overview: t.overview ?? '',
    genres: t.genres ?? [],
    categories: t.categories ?? [],
    languages: t.languages ?? [],
    rating: t.rating ?? null,
    maturity: t.maturity,
    runtimeMinutes: t.runtimeMinutes ?? null,
    images: {
      poster: t.images?.poster ?? null,
      backdrop: t.images?.backdrop ?? null,
      logo: t.images?.logo ?? null,
    },
    trailer: t.trailer?.ref ? { provider: t.trailer.provider, ref: t.trailer.ref } : null,
    playable,
    quality: qualityLabel(t.media?.height),
    seasonCount: (t.seasons ?? []).filter((s: Doc) => s.number > 0).length,
    addedAt: t.createdAt,
  };
}

export function titleDetail(t: Doc) {
  return {
    ...titleCard(t),
    originalName: t.originalName ?? null,
    tagline: t.tagline ?? null,
    ratings: t.ratings ?? null,
    cast: t.cast ?? [],
    attribution: t.attribution ?? null,
    externalIds: {
      tmdb: t.externalIds?.tmdb ?? null,
      imdb: t.externalIds?.imdb ?? null,
      anilist: t.externalIds?.anilist ?? null,
    },
    media: mediaSummary(t.media),
    seasons: (t.seasons ?? []).map((s: Doc) => ({
      number: s.number,
      name: s.name ?? `Season ${s.number}`,
      posterUrl: s.posterUrl ?? null,
      episodes: (s.episodes ?? []).map((e: Doc) => ({
        number: e.number,
        name: e.name,
        overview: e.overview ?? '',
        runtimeMinutes: e.runtimeMinutes ?? null,
        stillUrl: e.stillUrl ?? null,
        airDate: e.airDate ?? null,
        playable: Boolean(e.media),
        media: mediaSummary(e.media),
        markers: {
          introStart: e.introStart ?? null,
          introEnd: e.introEnd ?? null,
          recapEnd: e.recapEnd ?? null,
          creditsStart: e.creditsStart ?? null,
        },
      })),
    })),
    metadataStatus: t.metadata?.status ?? 'PENDING',
  };
}
