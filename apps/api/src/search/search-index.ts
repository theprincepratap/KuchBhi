import { allowedMaturities, type ViewerContext } from '@kuchbhi/types';
import { Title } from '../db/models';
import { normalize, tokenize, wordScore } from './fuzzy';

interface Entry {
  id: string;
  slug: string;
  name: string;
  norm: string;
  fields: { tokens: string[]; weight: number }[];
  cast: string[];
  kind: string;
  year: number | null;
  genres: string[];
  languages: string[];
  categories: string[];
  maturity: string;
  popularity: number;
  playable: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  doc: Record<string, any>;
}

export interface SearchOptions {
  kind?: string;
  genre?: string;
  language?: string;
  limit?: number;
}

const REFRESH_MS = 60_000;

/**
 * In-memory, typo-tolerant search over the catalog. Rebuilt from MongoDB at most once a
 * minute (or right after a library sync). A personal library of a few thousand titles
 * searches in well under a millisecond, so no separate search server is needed.
 */
class SearchIndex {
  private entries: Entry[] = [];
  private builtAt = 0;
  private building: Promise<void> | null = null;

  invalidate() {
    this.builtAt = 0;
  }

  private async ensure() {
    if (Date.now() - this.builtAt < REFRESH_MS) return;
    this.building ??= this.build().finally(() => {
      this.building = null;
    });
    await this.building;
  }

  private async build() {
    const docs = await Title.find({ hidden: { $ne: true }, missing: { $ne: true } }).lean();
    this.entries = docs.map((t) => {
      const cast = (t.cast ?? [])
        .slice(0, 10)
        .map((c) => c.name ?? '')
        .filter(Boolean);
      return {
        id: String(t._id),
        slug: t.slug,
        name: t.name,
        norm: normalize(t.name),
        fields: [
          { tokens: tokenize(t.name), weight: 10 },
          { tokens: tokenize(t.originalName ?? ''), weight: 8 },
          { tokens: cast.flatMap(tokenize), weight: 3 },
          { tokens: (t.genres ?? []).flatMap(tokenize), weight: 2 },
        ],
        cast,
        kind: t.kind,
        year: t.year ?? null,
        genres: t.genres ?? [],
        languages: t.languages ?? [],
        categories: t.categories ?? [],
        maturity: t.maturity,
        popularity: t.popularity ?? 0,
        playable:
          Boolean(t.media) ||
          (t.seasons ?? []).some((s) => (s.episodes ?? []).some((e) => e.media)),
        doc: t as Record<string, unknown>,
      };
    });
    this.builtAt = Date.now();
  }

  async search(query: string, viewer: ViewerContext, opts: SearchOptions = {}) {
    await this.ensure();
    const words = tokenize(query);
    if (!words.length) return { titles: [], people: [] };
    const allowed = new Set<string>(allowedMaturities(viewer));
    const qNorm = normalize(query);
    const scored: { e: Entry; score: number }[] = [];
    const people = new Map<string, { name: string; count: number; score: number }>();

    for (const e of this.entries) {
      if (!allowed.has(e.maturity)) continue;
      if (opts.kind && e.kind !== opts.kind) continue;
      if (opts.genre && !e.genres.includes(opts.genre)) continue;
      if (opts.language && !e.languages.includes(opts.language)) continue;

      let total = 0;
      let matched = 0;
      words.forEach((q, i) => {
        const isPrefix = i === words.length - 1;
        let best = 0;
        for (const f of e.fields) {
          for (const w of f.tokens) {
            const s = wordScore(q, w, isPrefix) * f.weight;
            if (s > best) best = s;
          }
        }
        if (best > 0) matched++;
        total += best;
      });
      // Every word must match (one may miss in long queries).
      if (matched < words.length - (words.length >= 3 ? 1 : 0) || total === 0) continue;
      let score = total / words.length;
      if (e.norm === qNorm) score += 6;
      else if (e.norm.startsWith(qNorm)) score += 3;
      score += Math.log10(1 + e.popularity) * 0.3 + (e.playable ? 0.5 : 0);
      scored.push({ e, score });

      // People: cast whose name matches the whole query.
      for (const c of e.cast) {
        const cWords = tokenize(c);
        const ok = words.every((q, i) =>
          cWords.some((w) => wordScore(q, w, i === words.length - 1) > 0),
        );
        if (ok) {
          const p = people.get(c) ?? { name: c, count: 0, score: 0 };
          p.count++;
          p.score = Math.max(p.score, normalize(c) === qNorm ? 2 : 1);
          people.set(c, p);
        }
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return {
      titles: scored.slice(0, opts.limit ?? 48).map((s) => s.e.doc),
      people: [...people.values()]
        .sort((a, b) => b.score - a.score || b.count - a.count)
        .slice(0, 6),
    };
  }
}

export const searchIndex = new SearchIndex();
