'use client';

import { Button, cn } from '@kuchbhi/ui';
import { Info, Play, Volume2, VolumeX } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import type { RowItem } from '@/lib/api-types';
import { GENRE_NAMES, MATURITY_LABEL, titleMeta } from '@/lib/format';
import { useInfo } from '@/lib/lists-store';
import { YouTube } from './youtube';

/** Full-bleed featured title: backdrop first, then the muted trailer fades in. */
export function Hero({
  item,
  autoplay,
  children,
  compact,
}: {
  item: RowItem;
  autoplay: boolean;
  children?: ReactNode;
  compact?: boolean;
}) {
  const show = useInfo((s) => s.show);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(true);
  const trailer = item.trailer?.provider === 'youtube' ? item.trailer.ref : null;

  useEffect(() => {
    if (!autoplay || !trailer || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const t = setTimeout(() => setPlaying(true), 1800);
    return () => clearTimeout(t);
  }, [autoplay, trailer]);

  const showVideo = playing && !ended && trailer;

  return (
    <section
      aria-label={`Featured: ${item.name}`}
      className={cn(
        'relative isolate overflow-hidden',
        compact ? 'h-[62vh] min-h-[420px]' : 'h-[78vh] min-h-[520px]',
      )}
    >
      <div className="absolute inset-0 -z-10">
        {item.images.backdrop && (
          <Image
            src={item.images.backdrop}
            alt=""
            fill
            priority
            sizes="100vw"
            className={cn(
              'object-cover transition-opacity duration-1000',
              showVideo && started && 'opacity-0',
            )}
          />
        )}
        {showVideo && (
          <YouTube
            id={trailer}
            muted={muted}
            onPlaying={() => setStarted(true)}
            onEnded={() => setEnded(true)}
            title={`${item.name} trailer`}
            className={cn(
              'absolute top-1/2 left-1/2 aspect-video h-[130%] min-w-full -translate-x-1/2 -translate-y-1/2 transition-opacity duration-1000',
              started ? 'opacity-100' : 'opacity-0',
            )}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-background via-background/60 to-transparent" />
      </div>

      <div
        className={cn(
          'flex h-full max-w-[1600px] flex-col justify-end px-4 sm:px-8',
          children ? 'pb-[18rem] sm:pb-[19rem]' : 'pb-24 sm:pb-28',
        )}
      >
        <div className="max-w-xl">
          {item.images.logo ? (
            <h1 className="relative mb-4 h-24 w-[min(80vw,26rem)] sm:h-32">
              <Image
                src={item.images.logo}
                alt={item.name}
                fill
                sizes="26rem"
                className="object-contain object-left-bottom drop-shadow-2xl"
              />
            </h1>
          ) : (
            <h1 className="mb-3 font-display text-4xl font-extrabold tracking-tight text-balance drop-shadow-lg sm:text-6xl">
              {item.name}
            </h1>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-white/85">
            {item.rating ? (
              <span className="font-semibold text-green-400">★ {item.rating.toFixed(1)}</span>
            ) : null}
            {item.maturity && (
              <span className="rounded border border-white/50 px-1.5 text-xs">
                {MATURITY_LABEL[item.maturity]}
              </span>
            )}
            {titleMeta(item).map((m) => (
              <span key={m}>{m}</span>
            ))}
            {item.genres.slice(0, 3).map((g) => (
              <span key={g} className="text-white/70">
                · {GENRE_NAMES[g] ?? g}
              </span>
            ))}
          </div>
          <p
            className={cn(
              'line-clamp-3 text-base text-white/90 drop-shadow transition-opacity duration-700 sm:text-lg',
              showVideo && started && 'sm:line-clamp-2',
            )}
          >
            {item.overview}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {item.playable && item.slug && (
              <Button asChild variant="play" size="lg">
                <Link href={`/watch/${item.slug}`}>
                  <Play className="fill-current" /> Play
                </Link>
              </Button>
            )}
            <Button
              variant="glass"
              size="lg"
              onClick={() => show({ slug: item.slug, tmdbId: item.tmdbId })}
            >
              <Info /> More info
            </Button>
          </div>
        </div>
      </div>

      {showVideo && started && (
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute trailer' : 'Mute trailer'}
          className={cn(
            'absolute right-4 grid size-11 place-items-center rounded-full border border-white/60 bg-black/30 hover:bg-black/50 sm:right-8',
            children ? 'bottom-[19.5rem]' : 'bottom-28',
          )}
        >
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
      )}
      {children && <div className="absolute inset-x-0 bottom-0">{children}</div>}
    </section>
  );
}
