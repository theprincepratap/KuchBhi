/** Indian-style certificate labels for our maturity levels. */
export const MATURITY_LABEL: Record<string, string> = {
  KIDS: 'U',
  TEEN: 'U/A 13+',
  ADULT_GENERAL: 'A',
  ADULT_18_PLUS: '18+',
};

export function runtime(min: number | null | undefined): string | null {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function titleMeta(t: {
  year: number | null;
  runtimeMinutes?: number | null;
  seasonCount?: number;
  kind: string;
}): string[] {
  const parts: string[] = [];
  if (t.year) parts.push(String(t.year));
  if (t.kind === 'SERIES' && t.seasonCount)
    parts.push(`${t.seasonCount} Season${t.seasonCount > 1 ? 's' : ''}`);
  else if (t.runtimeMinutes) parts.push(runtime(t.runtimeMinutes)!);
  return parts;
}

export const GENRE_NAMES: Record<string, string> = {
  action: 'Action',
  adventure: 'Adventure',
  animation: 'Animation',
  comedy: 'Comedy',
  crime: 'Crime',
  documentary: 'Documentary',
  drama: 'Drama',
  family: 'Family',
  fantasy: 'Fantasy',
  history: 'History',
  horror: 'Horror',
  music: 'Music',
  mystery: 'Mystery',
  romance: 'Romance',
  'sci-fi': 'Sci-Fi',
  thriller: 'Thriller',
  war: 'War',
  western: 'Western',
  kids: 'Kids',
  reality: 'Reality',
  talk: 'Talk',
  mythology: 'Mythology',
  sports: 'Sports',
  'stand-up': 'Stand-up',
};

export const LANGUAGE_NAMES: Record<string, string> = {
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  bn: 'Bengali',
  pa: 'Punjabi',
  gu: 'Gujarati',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  zh: 'Chinese',
  de: 'German',
};

/** A tiny dark shimmer used as the blur placeholder for remote images. */
export const BLUR_DATA_URL =
  'data:image/svg+xml;base64,' +
  (typeof btoa === 'function' ? btoa : (s: string) => Buffer.from(s).toString('base64'))(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#26211f"/></svg>',
  );
