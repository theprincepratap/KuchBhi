/** Small, dependency-free typo-tolerant matching for the in-memory search index. */

export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function tokenize(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

/** Damerau-Levenshtein distance, giving up early once it exceeds `max`. */
export function distance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, prev2[j - 2]! + 1);
      cur[j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2.splice(0, prev2.length, ...prev);
    prev = cur;
  }
  return prev[b.length]!;
}

/** How many typos a query word may have. */
export function allowedTypos(word: string): number {
  if (word.length <= 3) return 0;
  if (word.length <= 6) return 1;
  return 2;
}

/**
 * Score how well one query word matches one indexed word (0 = no match).
 * The last word the user is still typing may match as a prefix.
 */
export function wordScore(q: string, w: string, isPrefix: boolean): number {
  if (q === w) return 1;
  if (isPrefix && w.startsWith(q)) return q.length >= 2 ? 0.9 : 0.6;
  // While typing, a short word may still have one typo ("buk" → "buck").
  const typos = allowedTypos(q) || (isPrefix && q.length >= 3 ? 1 : 0);
  if (!typos) return 0;
  // Prefix with a typo, e.g. "interstel" → "interstellar".
  const d =
    isPrefix && w.length > q.length
      ? Math.min(
          distance(q, w.slice(0, q.length), typos),
          distance(q, w.slice(0, q.length + 1), typos),
        )
      : distance(q, w, typos);
  return d <= typos ? 0.8 - 0.12 * d : 0;
}
