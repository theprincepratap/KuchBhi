/** Turns media file and folder names into title / year / season / episode. Pure functions. */

export const VIDEO_EXT = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.m4v',
  '.avi',
  '.ts',
  '.m2ts',
  '.wmv',
]);
export const SUB_EXT = new Set(['.srt', '.vtt', '.ass', '.ssa']);
/** Folders with bonus material, never treated as titles or episodes. */
export const EXTRAS_DIRS =
  /^(extras?|featurettes?|behind the scenes|deleted scenes|interviews|trailers?|samples?|specials? features?)$/i;

const RELEASE_TAGS =
  /\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|hdr10?\+?|dv|dolby ?vision|bluray|blu-ray|brrip|bdrip|web-?dl|web-?rip|webrip|hdtv|hdrip|dvdrip|dvdscr|remux|x26[45]|h\.?26[45]|hevc|avc|aac\d?(\.\d)?|ac3|eac3|ddp?\d?(\.\d)?|dts(-hd)?|truehd|atmos|10bit|8bit|hindi|english|dual[ .-]?audio|multi|esub|esubs|subbed|dubbed|proper|repack|extended|unrated|directors? cut|imax|amzn|nf|hs|zee5|jc)\b.*$/i;

export interface ParsedName {
  title: string;
  year: number | null;
}

export interface ParsedEpisode extends ParsedName {
  season: number;
  episode: number;
  /** Second episode for double-episode files like S01E01E02. */
  episodeEnd?: number;
  episodeTitle?: string;
}

function tidy(s: string): string {
  return s
    .replace(/\[[^\]]*\]/g, ' ') // [Group] [1080p]
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/\s+-\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function stripExt(name: string): string {
  return name.replace(/\.[a-z0-9]{2,4}$/i, '');
}

/** "The.Matrix.1999.1080p.BluRay.x264" → { title: "The Matrix", year: 1999 }. */
export function parseTitle(raw: string): ParsedName {
  let s = tidy(stripExt(raw));
  // "(1999)" or a bare year that isn't the whole title ("1917", "2012" stay titles).
  const paren = s.match(/^(.*?)\s*\((\d{4})\)/);
  if (paren && isYear(paren[2]!)) return { title: clean(paren[1]!), year: Number(paren[2]) };
  const bare = [...s.matchAll(/(?:^|\s)((?:19|20)\d{2})(?=\s|$)/g)]
    .filter((m) => m.index! > 0)
    .pop();
  if (bare && isYear(bare[1]!)) {
    const before = s.slice(0, bare.index).trim();
    if (before) return { title: clean(before), year: Number(bare[1]) };
  }
  s = s.replace(RELEASE_TAGS, '').trim();
  return { title: clean(s), year: null };
}

/** Recognises S01E02, S1E2E3, 1x02, and "Show - 05" (absolute numbering, common for anime). */
export function parseEpisode(
  raw: string,
  opts: { allowAbsolute?: boolean; seasonHint?: number | null } = {},
): ParsedEpisode | null {
  const s = tidy(stripExt(raw));
  let m = s.match(/^(.*?)\s*\bS(\d{1,2})\s*E(\d{1,4})(?:\s*-?\s*E?(\d{1,4}))?\b\s*(.*)$/i);
  if (m) return build(m[1]!, Number(m[2]), Number(m[3]), m[4], m[5]);
  m = s.match(/^(.*?)\s*\b(\d{1,2})x(\d{2,3})\b\s*(.*)$/i);
  if (m) return build(m[1]!, Number(m[2]), Number(m[3]), undefined, m[4]);
  m = s.match(/^(.*?)\s*\bseason\s*(\d{1,2})\s*episode\s*(\d{1,4})\b\s*(.*)$/i);
  if (m) return build(m[1]!, Number(m[2]), Number(m[3]), undefined, m[4]);
  if (opts.allowAbsolute) {
    // "[Group] Show Name - 05 [1080p]" / "Show Name - 105v2" / "Ep 12"
    m =
      s.match(/^(.*?)\s+-\s+(\d{1,4})(?:v\d)?(?:\s|$)(.*)$/) ??
      s.match(/^(.*?)\s*\b(?:ep|episode|e)\s*(\d{1,4})\b\s*(.*)$/i);
    if (m) return build(m[1]!, opts.seasonHint ?? 1, Number(m[2]), undefined, m[3]);
  }
  return null;
}

/** "Season 2", "S02", "Series 3" → 2 / 2 / 3. "Specials" → 0. */
export function parseSeasonFolder(name: string): number | null {
  if (/^specials?$/i.test(name.trim())) return 0;
  const m = name.match(/^(?:season|series|s)\s*0*(\d{1,2})$/i);
  return m ? Number(m[1]) : null;
}

/** Sidecar subtitle language: "Movie.en.srt" → "en", "Movie.Hindi.forced.srt" → "hi". */
export function subtitleLang(file: string, videoBase: string): string | null {
  const rest = stripExt(file)
    .slice(videoBase.length)
    .replace(/^[._ -]+/, '')
    .toLowerCase();
  if (!rest) return null;
  const token = rest.split(/[._ -]/)[0]!;
  return LANG_ALIASES[token] ?? (/^[a-z]{2}$/.test(token) ? token : null);
}

const LANG_ALIASES: Record<string, string> = {
  eng: 'en',
  english: 'en',
  hin: 'hi',
  hindi: 'hi',
  tam: 'ta',
  tamil: 'ta',
  tel: 'te',
  telugu: 'te',
  mal: 'ml',
  malayalam: 'ml',
  kan: 'kn',
  kannada: 'kn',
  mar: 'mr',
  marathi: 'mr',
  ben: 'bn',
  bengali: 'bn',
  pan: 'pa',
  punjabi: 'pa',
  jpn: 'ja',
  japanese: 'ja',
  kor: 'ko',
  korean: 'ko',
  spa: 'es',
  spanish: 'es',
  fre: 'fr',
  fra: 'fr',
  french: 'fr',
  chi: 'zh',
  zho: 'zh',
  chinese: 'zh',
  ger: 'de',
  deu: 'de',
  german: 'de',
};

/** Language for an ffprobe stream tag like "hin" / "eng" / "und". */
export function normalizeLang(tag: string | undefined | null): string | null {
  if (!tag) return null;
  const t = tag.toLowerCase();
  if (t === 'und' || t === 'unknown') return null;
  return LANG_ALIASES[t] ?? (t.length === 2 ? t : null);
}

export function slugify(s: string): string {
  return (
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'title'
  );
}

function build(
  show: string,
  season: number,
  episode: number,
  end: string | undefined,
  rest: string | undefined,
): ParsedEpisode {
  const parsed = parseTitle(show);
  const episodeTitle = clean((rest ?? '').replace(/^[-–\s]+/, '').replace(RELEASE_TAGS, ''));
  return {
    title: parsed.title,
    year: parsed.year,
    season,
    episode,
    ...(end && Number(end) > episode ? { episodeEnd: Number(end) } : {}),
    ...(episodeTitle ? { episodeTitle } : {}),
  };
}

function clean(s: string) {
  return s
    .replace(RELEASE_TAGS, '')
    .replace(/[\s\-–:,(]+$/g, '')
    .replace(/^[\s\-–]+/, '')
    .trim();
}

function isYear(y: string) {
  const n = Number(y);
  return n >= 1880 && n <= new Date().getFullYear() + 2;
}
