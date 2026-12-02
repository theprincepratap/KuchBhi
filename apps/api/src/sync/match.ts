/** Decide whether a provider search result is the same title as a library item. */

const STOP = new Set(['the', 'a', 'an', 'and', 'of', 'ka', 'ki', 'ke']);

export function normalizeName(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokens(s: string): string[] {
  return normalizeName(s)
    .split(' ')
    .filter((t) => t && !STOP.has(t));
}

function bigrams(s: string): string[] {
  const t = normalizeName(s).replace(/ /g, '');
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}

/** 0..1 similarity: exact match 1, otherwise the better of token overlap and bigram Dice. */
export function nameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (normalizeName(a) === normalizeName(b)) return 1;
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  const inter = [...ta].filter((t) => tb.has(t)).length;
  const tokenScore = ta.size && tb.size ? (2 * inter) / (ta.size + tb.size) : 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  const counts = new Map<string, number>();
  for (const g of bb) counts.set(g, (counts.get(g) ?? 0) + 1);
  let hits = 0;
  for (const g of ba) {
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      hits++;
      counts.set(g, n - 1);
    }
  }
  const dice = ba.length + bb.length ? (2 * hits) / (ba.length + bb.length) : 0;
  return Math.max(tokenScore, dice);
}

export interface Candidate {
  name: string;
  originalName?: string;
  year: number | null;
  popularity?: number;
}

/** Score a candidate against what we parsed from the file name. */
export function matchScore(want: { name: string; year: number | null }, c: Candidate): number {
  const sim = Math.max(
    nameSimilarity(want.name, c.name),
    c.originalName ? nameSimilarity(want.name, c.originalName) : 0,
  );
  let score = sim;
  if (want.year && c.year) {
    const diff = Math.abs(want.year - c.year);
    score += diff === 0 ? 0.15 : diff === 1 ? 0.05 : -0.35;
  }
  // Tiny tie-breaker so the well-known film wins over an obscure namesake.
  score += Math.min(0.05, Math.log10(1 + (c.popularity ?? 0)) / 60);
  return Math.round(score * 1000) / 1000;
}

export const MATCH_THRESHOLD = 0.72;

export function bestMatch<T extends Candidate>(
  want: { name: string; year: number | null },
  candidates: T[],
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const c of candidates) {
    const score = matchScore(want, c);
    if (!best || score > best.score) best = { item: c, score };
  }
  return best && best.score >= MATCH_THRESHOLD ? best : null;
}

/**
 * Map an age certification to our maturity. Never returns KIDS (only the kids/ folder or
 * the admin can make something a kids title) and never ADULT_18_PLUS (only the adult/ folder).
 */
export function maturityFromCertification(
  cert: string | null | undefined,
): 'TEEN' | 'ADULT_GENERAL' | null {
  if (!cert) return null;
  const c = cert.toUpperCase().replace(/\s+/g, '');
  if (['U', 'G', 'TV-Y', 'TV-Y7', 'TV-G', 'PG', 'TV-PG', 'U/A7+', 'UA7+', 'UA', 'U/A'].includes(c))
    return 'TEEN';
  return 'ADULT_GENERAL';
}
