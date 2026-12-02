'use client';

import { Button, cn } from '@kuchbhi/ui';
import { Award, Check, Play, Plus, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { YouTube } from '@/components/browse/youtube';
import { api } from '@/lib/api-client';
import type { RowItem, TitleDetail } from '@/lib/api-types';
import { BLUR_DATA_URL, GENRE_NAMES, LANGUAGE_NAMES, MATURITY_LABEL, runtime } from '@/lib/format';
import { useInfo, useLists } from '@/lib/lists-store';
import { ReportButton } from './report-button';

export type Loaded =
  | { kind: 'library'; title: TitleDetail; similar: RowItem[] }
  | { kind: 'discover'; title: TitleDetail; inLibrary: string | null };

export interface Progress {
  latest: {
    season: number | null;
    episode: number | null;
    positionSec: number;
    durationSec: number;
    completed: boolean;
  } | null;
  episodes: Record<string, { positionSec: number; durationSec: number; completed: boolean }>;
}

/** Full details for a title: shared by the "More info" modal and the /title/[slug] page. */
export function TitleDetailView({
  data,
  autoplay,
  onSimilar,
}: {
  data: Loaded;
  autoplay: boolean;
  onSimilar: (slug: string) => void;
}) {
  const t = data.title;
  const libraryId = data.kind === 'library' ? t.id : undefined;
  const [season, setSeason] = useState<number | null>(
    () => (t.seasons.find((s) => s.number > 0) ?? t.seasons[0])?.number ?? null,
  );
  const [trailerPlaying, setTrailerPlaying] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!libraryId) return;
    let cancelled = false;
    api<Progress>(`/progress/${libraryId}`)
      .then((p) => {
        if (cancelled) return;
        setProgress(p);
        if (p.latest?.season != null) setSeason(p.latest.season);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [libraryId]);

  return (
    <>
      <div className="relative">
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          {t.images.backdrop && (
            <Image
              src={t.images.backdrop}
              alt=""
              fill
              sizes="58rem"
              className="object-cover"
              placeholder="blur"
              blurDataURL={BLUR_DATA_URL}
            />
          )}
          {autoplay && t.trailer?.provider === 'youtube' && (
            <YouTube
              key={t.trailer.ref}
              id={t.trailer.ref}
              onPlaying={() => setTrailerPlaying(true)}
              className={cn(
                'absolute inset-0 h-full w-full transition-opacity duration-700',
                trailerPlaying ? 'opacity-100' : 'opacity-0',
              )}
              title={`${t.name} trailer`}
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-card to-transparent" />
        </div>
        {/* Below the artwork on phones, over it on larger screens. */}
        <div className="relative -mt-10 px-6 sm:absolute sm:right-6 sm:bottom-6 sm:left-10 sm:mt-0 sm:px-0">
          {t.images.logo ? (
            <h2 className="relative mb-4 h-16 w-[min(60%,22rem)] sm:h-24">
              <Image
                src={t.images.logo}
                alt={t.name}
                fill
                sizes="22rem"
                className="object-contain object-left-bottom drop-shadow-xl"
              />
            </h2>
          ) : (
            <h2 className="mb-3 font-display text-3xl font-extrabold text-white drop-shadow-lg sm:text-5xl">
              {t.name}
            </h2>
          )}
          <Actions data={data} libraryId={libraryId} progress={progress} />
        </div>
      </div>

      <div className="grid gap-8 p-6 sm:grid-cols-[1fr_16rem] sm:p-10">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {t.rating ? (
              <span className="font-semibold text-green-400">★ {t.rating.toFixed(1)}</span>
            ) : null}
            {t.year && <span>{t.year}</span>}
            {t.maturity && (
              <span className="rounded border border-white/40 px-1.5 text-xs">
                {MATURITY_LABEL[t.maturity]}
              </span>
            )}
            {!t.maturity && t.certification && (
              <span className="rounded border border-white/40 px-1.5 text-xs">
                {t.certification}
              </span>
            )}
            {t.kind === 'SERIES' ? (
              <span>{seasonsLabel(t.seasons.filter((s) => s.number > 0).length)}</span>
            ) : (
              t.runtimeMinutes && <span>{runtime(t.runtimeMinutes)}</span>
            )}
            {t.media?.quality && (
              <span className="rounded border border-white/40 px-1 text-[10px] font-bold">
                {t.media.quality}
              </span>
            )}
          </div>
          {t.tagline && <p className="mt-3 text-muted-foreground italic">{t.tagline}</p>}
          <p className="mt-3 leading-relaxed">{t.overview || 'No description yet.'}</p>
          <ExternalRatings t={t} />
          {data?.kind === 'discover' && !data.inLibrary && (
            <p className="mt-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              This title isn&apos;t in your library. Add the file to your media folder and it will
              appear here, ready to play.
            </p>
          )}
          {t.attribution && <p className="mt-4 text-xs text-muted-foreground">{t.attribution}</p>}
          {libraryId && (
            <div className="mt-4">
              <ReportButton titleId={libraryId} name={t.name} />
            </div>
          )}
        </div>
        <dl className="space-y-3 text-sm">
          {t.cast.length > 0 && (
            <Meta label="Cast">
              {t.cast
                .slice(0, 5)
                .map((c) => c.name)
                .join(', ')}
            </Meta>
          )}
          {t.genres.length > 0 && (
            <Meta label="Genres">{t.genres.map((g) => GENRE_NAMES[g] ?? g).join(', ')}</Meta>
          )}
          {t.languages.length > 0 && (
            <Meta label="Languages">
              {t.languages.map((l) => LANGUAGE_NAMES[l] ?? l).join(', ')}
            </Meta>
          )}
          {t.media && t.media.audio.length > 0 && (
            <Meta label="Audio">{t.media.audio.map((l) => LANGUAGE_NAMES[l] ?? l).join(', ')}</Meta>
          )}
          {t.media && t.media.subtitles.length > 0 && (
            <Meta label="Subtitles">
              {t.media.subtitles.map((l) => LANGUAGE_NAMES[l] ?? l).join(', ')}
            </Meta>
          )}
        </dl>
      </div>

      {t.kind === 'SERIES' && t.seasons.length > 0 && (
        <Episodes t={t} season={season} setSeason={setSeason} progress={progress} />
      )}

      {t.cast.length > 0 && (
        <section className="px-6 pb-8 sm:px-10">
          <h3 className="mb-3 text-lg font-bold">Cast</h3>
          <ul className="scrollbar-none flex gap-4 overflow-x-auto">
            {t.cast.slice(0, 12).map((c) => (
              <li key={`${c.name}-${c.character}`} className="w-20 shrink-0 text-center">
                <span className="relative mx-auto block size-16 overflow-hidden rounded-full bg-muted">
                  {c.photoUrl && (
                    <Image src={c.photoUrl} alt="" fill sizes="4rem" className="object-cover" />
                  )}
                </span>
                <span className="mt-1.5 block truncate text-xs font-medium">{c.name}</span>
                {c.character && (
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {c.character}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data?.kind === 'library' && data.similar.length > 0 && (
        <section className="px-6 pb-10 sm:px-10">
          <h3 className="mb-3 text-lg font-bold">More like this</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.similar.slice(0, 9).map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => s.slug && onSimilar(s.slug)}
                  className="group w-full overflow-hidden rounded-lg bg-muted text-left"
                >
                  <span className="relative block aspect-video">
                    {(s.images.backdrop ?? s.images.poster) && (
                      <Image
                        src={(s.images.backdrop ?? s.images.poster)!}
                        alt=""
                        fill
                        sizes="18rem"
                        className="object-cover transition-transform group-hover:scale-105"
                      />
                    )}
                  </span>
                  <span className="block p-2.5">
                    <span className="block truncate text-sm font-semibold">{s.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[s.year, s.maturity && MATURITY_LABEL[s.maturity]]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Actions({
  data,
  libraryId,
  progress,
}: {
  data: Loaded;
  libraryId?: string;
  progress: Progress | null;
}) {
  const inList = useLists((s) => (libraryId ? s.myList.has(libraryId) : false));
  const rating = useLists((s) => (libraryId ? (s.ratings[libraryId] ?? 0) : 0));
  const toggleList = useLists((s) => s.toggleList);
  const rate = useLists((s) => s.rate);
  const show = useInfo((s) => s.show);
  const t = data.title;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {data.kind === 'library' && t.playable && (
        <Button asChild variant="play" size="lg">
          <Link href={playHref(t.slug!)}>
            {resumable(progress) ? <RotateCcw /> : <Play className="fill-current" />}{' '}
            {playLabel(t, progress)}
          </Link>
        </Button>
      )}
      {data.kind === 'discover' && data.inLibrary && (
        <Button variant="play" size="lg" onClick={() => show({ slug: data.inLibrary })}>
          Open in your library
        </Button>
      )}
      {libraryId && (
        <>
          <Round
            label={inList ? 'Remove from My List' : 'Add to My List'}
            onClick={() => void toggleList(libraryId)}
          >
            {inList ? <Check /> : <Plus />}
          </Round>
          <Round label="Not for me" active={rating === -1} onClick={() => void rate(libraryId, -1)}>
            <ThumbsDown className={rating === -1 ? 'fill-current' : ''} />
          </Round>
          <Round label="I like this" active={rating === 1} onClick={() => void rate(libraryId, 1)}>
            <ThumbsUp className={rating === 1 ? 'fill-current' : ''} />
          </Round>
          <Round label="Love this!" active={rating === 2} onClick={() => void rate(libraryId, 2)}>
            <span className="text-xs font-black">👍👍</span>
          </Round>
        </>
      )}
    </div>
  );
}

function Round({
  children,
  label,
  onClick,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        'grid size-11 place-items-center rounded-full border-2 border-white/60 bg-black/40 text-white transition-colors hover:border-white [&_svg]:size-5',
        active && 'border-white bg-white/15',
      )}
    >
      {children}
    </button>
  );
}

function ExternalRatings({ t }: { t: TitleDetail }) {
  const r = t.ratings;
  if (!r || (!r.imdb && !r.rottenTomatoes && !r.metacritic && !r.awards)) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
      {r.imdb && (
        <span className="rounded bg-[#f5c518] px-2 py-0.5 font-bold text-black">IMDb {r.imdb}</span>
      )}
      {r.rottenTomatoes && (
        <span className="rounded bg-[#fa320a] px-2 py-0.5 font-bold text-white">
          🍅 {r.rottenTomatoes}%
        </span>
      )}
      {r.metacritic && (
        <span className="rounded bg-[#66cc33] px-2 py-0.5 font-bold text-black">
          Metacritic {r.metacritic}
        </span>
      )}
      {r.awards && (
        <span className="flex items-center gap-1 text-muted-foreground">
          <Award className="size-4" /> {r.awards}
        </span>
      )}
    </div>
  );
}

function Episodes({
  t,
  season,
  setSeason,
  progress,
}: {
  t: TitleDetail;
  season: number | null;
  setSeason: (n: number) => void;
  progress: Progress | null;
}) {
  const current = t.seasons.find((s) => s.number === season) ?? t.seasons[0]!;
  return (
    <section className="px-6 pb-8 sm:px-10">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h3 className="text-lg font-bold">Episodes</h3>
        {t.seasons.length > 1 && (
          <select
            value={current.number}
            onChange={(e) => setSeason(Number(e.target.value))}
            aria-label="Season"
            className="rounded-md border bg-muted px-3 py-2 text-sm font-semibold"
          >
            {t.seasons.map((s) => (
              <option key={s.number} value={s.number}>
                {s.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {current.episodes ? (
        <ol className="divide-y divide-border">
          {current.episodes.map((e) => {
            const p = progress?.episodes[`${current.number}:${e.number}`];
            const pct = p
              ? p.completed
                ? 100
                : Math.min(100, (p.positionSec / Math.max(p.durationSec, 1)) * 100)
              : 0;
            const inner = (
              <>
                <span className="w-6 shrink-0 text-center text-xl text-muted-foreground">
                  {e.number}
                </span>
                <span className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-md bg-muted sm:w-40">
                  {e.stillUrl && (
                    <Image src={e.stillUrl} alt="" fill sizes="10rem" className="object-cover" />
                  )}
                  {e.playable && (
                    <span className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                      <Play className="size-8 fill-white text-white" />
                    </span>
                  )}
                  {pct > 0 && (
                    <span className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/30">
                      <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">{e.name}</span>
                    {e.runtimeMinutes && (
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {e.runtimeMinutes}m
                      </span>
                    )}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                    {e.overview}
                  </span>
                </span>
              </>
            );
            return (
              <li key={e.number}>
                {e.playable && t.slug ? (
                  <Link
                    href={`/watch/${t.slug}?s=${current.number}&e=${e.number}`}
                    className="group flex items-center gap-4 rounded-md py-4 hover:bg-muted/50"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div className="flex items-center gap-4 py-4 opacity-80">{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          {current.episodeCount ? `${current.episodeCount} episodes` : 'No episode list yet.'}
        </p>
      )}
    </section>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline text-muted-foreground">{label}: </dt>
      <dd className="inline">{children}</dd>
    </div>
  );
}

function resumable(p: Progress | null) {
  return !!p?.latest && (!p.latest.completed || p.latest.episode !== null);
}

function playHref(slug: string) {
  // The play endpoint already picks "where you left off" for series.
  return `/watch/${slug}`;
}

function playLabel(t: TitleDetail, p: Progress | null) {
  const l = p?.latest;
  if (!l) return 'Play';
  if (t.kind === 'SERIES' && l.season !== null && l.episode !== null)
    return l.completed ? 'Next episode' : `Resume S${l.season}:E${l.episode}`;
  return l.completed ? 'Play again' : 'Resume';
}

function seasonsLabel(n: number) {
  return `${n} Season${n === 1 ? '' : 's'}`;
}
