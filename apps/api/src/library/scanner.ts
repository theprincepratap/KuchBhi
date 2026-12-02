import { readdir, stat } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import type { MaturityRating } from '@kuchbhi/types';
import { Category, Title } from '../db/models';
import {
  EXTRAS_DIRS,
  parseEpisode,
  parseSeasonFolder,
  parseTitle,
  slugify,
  stripExt,
  SUB_EXT,
  subtitleLang,
  VIDEO_EXT,
} from './filename';
import { probe } from './probe';

interface FileInfo {
  abs: string;
  rel: string;
  name: string;
  size: number;
  mtimeMs: number;
  subtitles: { lang: string | null; label: string | null; ref: string }[];
}

interface EpisodeFile extends FileInfo {
  season: number;
  episode: number;
  episodeTitle?: string;
}

type Item =
  | { type: 'movie'; key: string; name: string; year: number | null; file: FileInfo }
  | { type: 'series'; key: string; name: string; year: number | null; episodes: EpisodeFile[] };

export interface ScanSummary {
  root: string;
  folders: Record<string, string[]>;
  unmappedFolders: string[];
  files: number;
  added: number;
  updated: number;
  unchanged: number;
  missing: number;
  probed: number;
  durationMs: number;
  /** Series that gained episodes in this scan (for "new episode" notifications). */
  newEpisodes: { titleId: string; name: string; slug: string; added: number; maturity: string }[];
}

const MIN_MOVIE_BYTES = 30 * 1024 * 1024; // smaller files in a movie folder are samples / extras

/**
 * Scan MEDIA_ROOT. Each top-level folder maps to categories via Category.libraryFolders
 * (e.g. "movies" → Movies). Every entry inside is one title: a folder with episodes becomes
 * a series, anything else a movie.
 */
export async function scanLibrary(
  root: string,
  log: (msg: string) => void = () => undefined,
): Promise<ScanSummary> {
  const started = Date.now();
  const categories = await Category.find().lean();
  const folderMap = new Map<
    string,
    { slug: string; maturity: MaturityRating; kids: boolean; adult: boolean }[]
  >();
  for (const c of categories) {
    for (const f of c.libraryFolders ?? []) {
      const list = folderMap.get(f.toLowerCase()) ?? [];
      list.push({
        slug: c.slug,
        maturity: c.maxMaturity as MaturityRating,
        kids: Boolean(c.kidsSafe && c.maxMaturity === 'KIDS'),
        adult: Boolean(c.requiresAdult),
      });
      folderMap.set(f.toLowerCase(), list);
    }
  }

  const summary: ScanSummary = {
    root,
    folders: {},
    unmappedFolders: [],
    files: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    missing: 0,
    probed: 0,
    durationMs: 0,
    newEpisodes: [],
  };
  const seen = new Set<string>();
  const top = await readdir(root, { withFileTypes: true }).catch((err: Error) => {
    throw new Error(`Can't read media folder ${root}: ${err.message}`);
  });

  for (const dir of top) {
    if (!dir.isDirectory() || dir.name.startsWith('.')) continue;
    const cats = folderMap.get(dir.name.toLowerCase());
    if (!cats) {
      summary.unmappedFolders.push(dir.name);
      continue;
    }
    const isAnime = cats.some((c) => c.slug === 'anime');
    const items = await collectItems(join(root, dir.name), root, isAnime);
    summary.folders[dir.name] = cats.map((c) => c.slug);
    for (const item of items) {
      seen.add(item.key);
      summary.files += item.type === 'movie' ? 1 : item.episodes.length;
      const result = await upsertItem(
        item,
        cats,
        (n) => (summary.probed += n),
        (e) => summary.newEpisodes.push(e),
      );
      summary[result]++;
      if (result === 'added')
        log(`added ${item.type} "${item.name}"${item.year ? ` (${item.year})` : ''}`);
    }
  }

  // Titles whose files are gone: hide them (keep history), and bring back ones that returned.
  const gone = await Title.updateMany(
    { libraryPath: { $exists: true, $nin: [...seen] }, missing: { $ne: true } },
    { missing: true },
  );
  summary.missing = gone.modifiedCount;
  await Title.updateMany({ libraryPath: { $in: [...seen] }, missing: true }, { missing: false });
  summary.durationMs = Date.now() - started;
  return summary;
}

async function collectItems(categoryDir: string, root: string, isAnime: boolean): Promise<Item[]> {
  const entries = await readdir(categoryDir, { withFileTypes: true });
  const items: Item[] = [];
  const loose = new Map<string, EpisodeFile[]>(); // episode files sitting directly in the category folder

  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = join(categoryDir, e.name);
    const key = toPosix(relative(root, abs));
    if (e.isFile() && VIDEO_EXT.has(extname(e.name).toLowerCase())) {
      const siblings = entries.filter((s) => s.isFile()).map((s) => s.name);
      const file = await fileInfo(abs, root, siblings);
      const ep = parseEpisode(e.name, { allowAbsolute: isAnime });
      if (ep) {
        const showKey = `${toPosix(relative(root, categoryDir))}/#${slugify(ep.title)}`;
        const list = loose.get(showKey) ?? [];
        list.push({
          ...file,
          season: ep.season,
          episode: ep.episode,
          episodeTitle: ep.episodeTitle,
        });
        loose.set(showKey, list);
        continue;
      }
      const t = parseTitle(e.name);
      items.push({ type: 'movie', key, name: t.title, year: t.year, file });
    } else if (e.isDirectory() && !EXTRAS_DIRS.test(e.name)) {
      const videos = await walkVideos(abs, root);
      if (!videos.length) continue;
      const t = parseTitle(e.name);
      const allowAbsolute = isAnime || videos.length >= 3;
      const episodes: EpisodeFile[] = [];
      for (const v of videos) {
        const parent = v.rel.split('/').slice(-2, -1)[0] ?? '';
        const seasonHint = parseSeasonFolder(parent);
        const ep = parseEpisode(v.name, { allowAbsolute, seasonHint });
        if (ep)
          episodes.push({
            ...v,
            season: seasonHint ?? ep.season,
            episode: ep.episode,
            episodeTitle: ep.episodeTitle,
          });
      }
      if (episodes.length) {
        items.push({
          type: 'series',
          key,
          name: t.title,
          year: t.year,
          episodes: dedupeEpisodes(episodes),
        });
      } else {
        const main = videos
          .filter((v) => !/\bsample\b/i.test(v.name))
          .sort((a, b) => b.size - a.size)[0];
        if (main && (main.size >= MIN_MOVIE_BYTES || videos.length === 1))
          items.push({ type: 'movie', key, name: t.title, year: t.year, file: main });
      }
    }
  }
  for (const [key, eps] of loose) {
    const first = parseEpisode(eps[0]!.name, { allowAbsolute: isAnime })!;
    items.push({
      type: 'series',
      key,
      name: first.title,
      year: first.year,
      episodes: dedupeEpisodes(eps),
    });
  }
  return items;
}

/** Keep one file per episode: the largest. */
function dedupeEpisodes(eps: EpisodeFile[]): EpisodeFile[] {
  const best = new Map<string, EpisodeFile>();
  for (const e of eps) {
    const k = `${e.season}:${e.episode}`;
    if (!best.has(k) || best.get(k)!.size < e.size) best.set(k, e);
  }
  return [...best.values()].sort((a, b) => a.season - b.season || a.episode - b.episode);
}

async function walkVideos(dir: string, root: string, depth = 0): Promise<FileInfo[]> {
  if (depth > 3) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const names = entries.filter((e) => e.isFile()).map((e) => e.name);
  const out: FileInfo[] = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = join(dir, e.name);
    if (e.isDirectory() && !EXTRAS_DIRS.test(e.name))
      out.push(...(await walkVideos(abs, root, depth + 1)));
    else if (e.isFile() && VIDEO_EXT.has(extname(e.name).toLowerCase()))
      out.push(await fileInfo(abs, root, names));
  }
  return out;
}

async function fileInfo(abs: string, root: string, siblings: string[]): Promise<FileInfo> {
  const st = await stat(abs);
  const name = abs.split(sep).pop()!;
  const base = stripExt(name);
  const rel = toPosix(relative(root, abs));
  const dirRel = rel.split('/').slice(0, -1).join('/');
  const subtitles = siblings
    .filter((s) => s !== name && s.startsWith(base) && SUB_EXT.has(extname(s).toLowerCase()))
    .map((s) => ({ lang: subtitleLang(s, base), label: null, ref: `${dirRel}/${s}` }));
  return { abs, rel, name, size: st.size, mtimeMs: st.mtimeMs, subtitles };
}

type StoredMedia = Record<string, unknown> & { durationSec?: number };

async function mediaFor(
  file: FileInfo,
  existing: Record<string, unknown> | null | undefined,
  onProbe: (n: number) => void,
): Promise<StoredMedia> {
  const probeKey = `${file.size}:${Math.round(file.mtimeMs)}`;
  const base = {
    provider: 'local-library',
    ref: file.rel,
    license: 'OWNED' as const,
    sizeBytes: file.size,
    probeKey,
  };
  if (existing && existing.probeKey === probeKey && existing.ref === file.rel) {
    return {
      ...existing,
      ...base,
      subtitles: mergeSubs(existing.subtitles as FileInfo['subtitles'] | undefined, file.subtitles),
    };
  }
  const p = await probe(file.abs);
  if (p) onProbe(1);
  return {
    ...base,
    container: p?.container ?? (extname(file.name).slice(1).toLowerCase() || undefined),
    durationSec: p?.durationSec ?? undefined,
    width: p?.width ?? undefined,
    height: p?.height ?? undefined,
    videoCodec: p?.videoCodec ?? undefined,
    audioTracks: p?.audioTracks ?? [],
    subtitles: mergeSubs(p?.subtitles, file.subtitles),
  };
}

function mergeSubs(a: FileInfo['subtitles'] | undefined, b: FileInfo['subtitles']) {
  const embedded = (a ?? []).filter((s) => s.ref.startsWith('embedded:'));
  return [...embedded, ...b];
}

async function upsertItem(
  item: Item,
  cats: { slug: string; maturity: MaturityRating; kids: boolean; adult: boolean }[],
  onProbe: (n: number) => void,
  onNewEpisodes: (e: ScanSummary['newEpisodes'][number]) => void = () => undefined,
): Promise<'added' | 'updated' | 'unchanged'> {
  const existing = await Title.findOne({ libraryPath: item.key }).lean();
  const adult = cats.some((c) => c.adult);
  const kids = cats.some((c) => c.kids);
  // Folder decides the extremes; regular titles start ADULT_GENERAL until matched.
  const maturity: MaturityRating = adult ? 'ADULT_18_PLUS' : kids ? 'KIDS' : 'ADULT_GENERAL';
  const categories = cats.map((c) => c.slug);

  let update: Record<string, unknown>;
  if (item.type === 'movie') {
    const media = await mediaFor(
      item.file,
      existing?.media as Record<string, unknown> | null,
      onProbe,
    );
    update = { kind: 'MOVIE', media, seasons: [] };
    if (!existing?.runtimeMinutes && media.durationSec)
      update.runtimeMinutes = Math.round(Number(media.durationSec) / 60);
  } else {
    const oldEpisodes = new Map<string, Record<string, unknown>>();
    for (const s of existing?.seasons ?? [])
      for (const e of s.episodes ?? [])
        oldEpisodes.set(`${s.number}:${e.number}`, e as unknown as Record<string, unknown>);
    const bySeason = new Map<number, Record<string, unknown>[]>();
    for (const f of item.episodes) {
      const old = oldEpisodes.get(`${f.season}:${f.episode}`);
      const media = await mediaFor(f, old?.media as Record<string, unknown> | null, onProbe);
      const ep = {
        ...(old ?? {}),
        number: f.episode,
        name: (old?.name as string) || f.episodeTitle || `Episode ${f.episode}`,
        overview: (old?.overview as string) ?? '',
        runtimeMinutes:
          (old?.runtimeMinutes as number) ??
          (media.durationSec ? Math.round(Number(media.durationSec) / 60) : undefined),
        media,
      };
      const list = bySeason.get(f.season) ?? [];
      list.push(ep);
      bySeason.set(f.season, list);
    }
    const oldSeasons = new Map((existing?.seasons ?? []).map((s) => [s.number, s]));
    update = {
      kind: 'SERIES',
      media: null,
      seasons: [...bySeason.entries()]
        .sort(([a], [b]) => a - b)
        .map(([number, episodes]) => ({
          number,
          name: oldSeasons.get(number)?.name ?? (number === 0 ? 'Specials' : `Season ${number}`),
          posterUrl: oldSeasons.get(number)?.posterUrl,
          episodes,
        })),
    };
  }

  if (!existing) {
    const doc = {
      ...update,
      name: item.name,
      year: item.year ?? undefined,
      slug: await uniqueSlug(item.name, item.year),
      libraryPath: item.key,
      categories,
      maturity,
      metadata: { status: adult ? ('SKIPPED' as const) : ('PENDING' as const), attempts: 0 },
    };
    await Title.create(doc);
    return 'added';
  }

  // Keep a stricter maturity if the folder changed (e.g. moved into kids/ or adult/).
  if (adult || kids) update.maturity = maturity;
  update.categories = categories;
  const before = JSON.stringify([
    existing.media,
    existing.seasons,
    existing.categories,
    existing.maturity,
  ]);
  const res = await Title.findOneAndUpdate(
    { _id: existing._id },
    { $set: update },
    { returnDocument: 'after' },
  ).lean();
  if (item.type === 'series' && res) {
    const before = (existing.seasons ?? []).reduce((n, s) => n + (s.episodes?.length ?? 0), 0);
    const after = (res.seasons ?? []).reduce((n, s) => n + (s.episodes?.length ?? 0), 0);
    if (after > before) {
      onNewEpisodes({
        titleId: String(res._id),
        name: res.name,
        slug: res.slug,
        added: after - before,
        maturity: res.maturity,
      });
    }
  }
  const after = JSON.stringify([res?.media, res?.seasons, res?.categories, res?.maturity]);
  return before === after ? 'unchanged' : 'updated';
}

export async function uniqueSlug(name: string, year: number | null | undefined): Promise<string> {
  const base = slugify(year ? `${name} ${year}` : name);
  let slug = base;
  for (let i = 2; await Title.exists({ slug }); i++) slug = `${base}-${i}`;
  return slug;
}

function toPosix(p: string) {
  return p.split(sep).join('/');
}
