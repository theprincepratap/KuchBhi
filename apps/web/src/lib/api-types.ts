export type Role = 'ADMIN' | 'MEMBER';

export interface ApiUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  adultConfirmed: boolean;
  hasAccountPin: boolean;
}

export interface Preferences {
  categories?: string[];
  languages?: string[];
  genres?: string[];
  subtitleLang?: string | null;
  audioLang?: string | null;
  autoplayNext?: boolean;
  autoplayPreviews?: boolean;
}

export interface ApiProfile {
  id: string;
  name: string;
  avatar: string;
  isKids: boolean;
  hasPin: boolean;
  adultEnabled: boolean;
  adultKeepHistory: boolean;
  onboarded: boolean;
  preferences: Preferences;
  maxMaturity: 'KIDS' | 'TEEN' | 'ADULT_GENERAL' | 'ADULT_18_PLUS' | null;
}

export interface Me {
  user: ApiUser;
  profile: ApiProfile | null;
  adultUnlocked: boolean;
  adultUnlockedUntil: string | null;
}

export interface ApiCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string;
  gradient: [string, string];
  requiresAdult: boolean;
}

export interface RowItem {
  key: string;
  slug: string | null;
  tmdbId: string | null;
  kind: string;
  name: string;
  year: number | null;
  overview: string;
  genres: string[];
  rating: number | null;
  maturity: string | null;
  runtimeMinutes: number | null;
  seasonCount: number;
  images: { poster: string | null; backdrop: string | null; logo: string | null };
  trailer: { provider: string; ref: string } | null;
  playable: boolean;
  inLibrary: boolean;
  quality: string | null;
  progress?: {
    positionSec: number;
    durationSec: number;
    season: number | null;
    episode: number | null;
  } | null;
}

export interface Row {
  id: string;
  title: string;
  style: 'landscape' | 'poster' | 'top10';
  href?: string;
  items: RowItem[];
}

export interface HomeCategory {
  slug: string;
  name: string;
  icon: string;
  gradient: [string, string];
  description: string | null;
  requiresAdult: boolean;
}

export interface HomeData {
  hero: RowItem | null;
  categories: HomeCategory[];
  rows: Row[];
}

export interface Lists {
  myList: string[];
  ratings: Record<string, number>;
}

export interface Episode {
  number: number;
  name: string;
  overview: string;
  runtimeMinutes: number | null;
  stillUrl: string | null;
  airDate: string | null;
  playable: boolean;
}

export interface TitleDetail {
  id?: string;
  slug?: string;
  tmdbId?: string;
  kind: string;
  name: string;
  originalName: string | null;
  tagline: string | null;
  overview: string;
  year: number | null;
  runtimeMinutes: number | null;
  genres: string[];
  languages: string[];
  rating: number | null;
  maturity?: string;
  certification?: string | null;
  ratings?: {
    imdb?: number | null;
    rottenTomatoes?: number | null;
    metacritic?: number | null;
    awards?: string | null;
  } | null;
  images: { poster: string | null; backdrop: string | null; logo?: string | null };
  trailer: { provider: string; ref: string } | null;
  cast: { name: string; character: string | null; photoUrl: string | null }[];
  attribution?: string | null;
  playable?: boolean;
  media?: {
    source: string | null;
    quality: string | null;
    audio: string[];
    subtitles: string[];
  } | null;
  seasons: {
    number: number;
    name: string;
    posterUrl?: string | null;
    episodeCount?: number;
    episodes?: Episode[];
  }[];
}
