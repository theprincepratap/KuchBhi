'use client';

import { Button, cn } from '@kuchbhi/ui';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Play, Plus, ThumbsUp } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RowItem } from '@/lib/api-types';
import { BLUR_DATA_URL, GENRE_NAMES, MATURITY_LABEL, titleMeta } from '@/lib/format';
import { useInfo, useLists } from '@/lib/lists-store';
import { YouTube } from './youtube';

const HOVER_DELAY = 500;
const TRAILER_DELAY = 1300;

export function TitleCard({
  item,
  variant = 'landscape',
  rank,
  autoplayPreviews = true,
  fluid = false,
}: {
  fluid?: boolean;
  item: RowItem;
  variant?: 'landscape' | 'poster' | 'top10';
  rank?: number;
  autoplayPreviews?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<DOMRect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useInfo((s) => s.show);

  const canHover = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const open = () => show({ slug: item.slug, tmdbId: item.tmdbId });

  const img =
    variant === 'landscape'
      ? (item.images.backdrop ?? item.images.poster)
      : (item.images.poster ?? item.images.backdrop);
  const pct = item.progress
    ? Math.min(100, (item.progress.positionSec / Math.max(item.progress.durationSec, 1)) * 100)
    : null;

  return (
    <div
      className={cn(
        'relative shrink-0 snap-start',
        fluid
          ? 'w-full'
          : variant === 'top10'
            ? 'flex items-end'
            : variant === 'poster'
              ? 'w-[8.5rem] sm:w-[10.5rem]'
              : 'w-[15rem] sm:w-[18rem]',
      )}
    >
      {variant === 'top10' && (
        <span
          aria-hidden
          className="pointer-events-none -mr-5 font-display text-[7.5rem] leading-[0.8] font-black text-transparent select-none [-webkit-text-stroke:3px_rgba(255,255,255,0.55)] sm:text-[9rem]"
        >
          {rank}
        </span>
      )}
      <button
        ref={ref}
        type="button"
        data-card
        onClick={open}
        onMouseEnter={() => {
          if (!canHover()) return;
          timer.current = setTimeout(
            () => setPreview(ref.current?.getBoundingClientRect() ?? null),
            HOVER_DELAY,
          );
        }}
        onMouseLeave={() => timer.current && clearTimeout(timer.current)}
        aria-label={`${item.name}${item.year ? `, ${item.year}` : ''}${item.inLibrary ? '' : ', not in your library'}`}
        className={cn(
          'group/card relative block overflow-hidden rounded-md bg-card text-left ring-offset-2 ring-offset-background transition-transform duration-200 focus-visible:scale-105 focus-visible:ring-3 focus-visible:ring-white focus-visible:outline-none',
          variant === 'landscape' ? 'aspect-video w-full' : 'aspect-[2/3] w-full',
          variant === 'top10' && 'w-[7rem] sm:w-[8rem]',
        )}
      >
        {img ? (
          <Image
            src={img}
            alt=""
            fill
            sizes={variant === 'landscape' ? '(min-width: 640px) 18rem, 15rem' : '10.5rem'}
            className="object-cover"
            placeholder="blur"
            blurDataURL={BLUR_DATA_URL}
          />
        ) : (
          <span className="absolute inset-0 bg-gradient-to-br from-zinc-700 to-zinc-900" />
        )}
        {(variant === 'landscape' || !img) && (
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2.5 pt-8">
            <span className="line-clamp-2 text-sm font-bold text-white drop-shadow">
              {item.name}
            </span>
          </span>
        )}
        {!item.inLibrary && (
          <span className="absolute top-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white/80 uppercase">
            Discover
          </span>
        )}
        {item.quality === '4K' && (
          <span className="absolute top-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
            4K
          </span>
        )}
        {pct !== null && (
          <span className="absolute inset-x-2 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/30">
            <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
          </span>
        )}
      </button>
      {preview &&
        createPortal(
          <HoverPreview
            item={item}
            anchor={preview}
            onClose={() => setPreview(null)}
            onInfo={open}
            autoplay={autoplayPreviews}
          />,
          document.body,
        )}
    </div>
  );
}

/** The enlarged card shown on hover, positioned over the original card (Netflix-style). */
function HoverPreview({
  item,
  anchor,
  onClose,
  onInfo,
  autoplay,
}: {
  item: RowItem;
  anchor: DOMRect;
  onClose: () => void;
  onInfo: () => void;
  autoplay: boolean;
}) {
  const [trailer, setTrailer] = useState(false);
  const [playing, setPlaying] = useState(false);
  const inList = useLists((s) => (item.inLibrary ? s.myList.has(item.key.slice(2)) : false));
  const liked = useLists((s) => (item.inLibrary ? (s.ratings[item.key.slice(2)] ?? 0) > 0 : false));
  const toggleList = useLists((s) => s.toggleList);
  const rate = useLists((s) => s.rate);
  const id = item.key.slice(2);

  useEffect(() => {
    if (!autoplay || !item.trailer || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const t = setTimeout(() => setTrailer(true), TRAILER_DELAY - HOVER_DELAY);
    return () => clearTimeout(t);
  }, [autoplay, item.trailer]);

  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('scroll', close, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', close, { capture: true });
  }, [onClose]);

  const width = Math.max(anchor.width * 1.45, 300);
  const left = Math.min(
    Math.max(anchor.left + anchor.width / 2 - width / 2, 12),
    window.innerWidth - width - 12,
  );
  const top = Math.max(anchor.top + anchor.height / 2 - (width * 9) / 16 / 2 - 30, 70);
  const img = item.images.backdrop ?? item.images.poster;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onMouseLeave={onClose}
        style={{ position: 'fixed', left, top, width, zIndex: 60 }}
        className="overflow-hidden rounded-lg bg-card shadow-2xl ring-1 ring-white/10"
      >
        <button
          type="button"
          onClick={onInfo}
          className="relative block aspect-video w-full overflow-hidden bg-black"
          aria-label={`More info: ${item.name}`}
        >
          {img && <Image src={img} alt="" fill sizes="28rem" className="object-cover" />}
          {trailer && item.trailer && (
            <YouTube
              id={item.trailer.ref}
              onPlaying={() => setPlaying(true)}
              className={cn(
                'absolute inset-0 h-full w-full scale-[1.35] transition-opacity duration-500',
                playing ? 'opacity-100' : 'opacity-0',
              )}
              title={`${item.name} trailer`}
            />
          )}
          {item.images.logo ? (
            <span className="absolute bottom-2 left-3 h-10 w-2/3">
              <Image
                src={item.images.logo}
                alt=""
                fill
                sizes="16rem"
                className="object-contain object-left-bottom drop-shadow-lg"
              />
            </span>
          ) : (
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-left font-bold text-white">
              {item.name}
            </span>
          )}
        </button>
        <div className="space-y-2.5 p-3.5">
          <div className="flex items-center gap-2">
            {item.playable && item.slug ? (
              <Button asChild variant="play" size="icon" className="size-9 rounded-full">
                <Link href={`/watch/${item.slug}`} aria-label={`Play ${item.name}`}>
                  <Play className="fill-current" />
                </Link>
              </Button>
            ) : null}
            {item.inLibrary && (
              <>
                <CircleButton
                  label={inList ? 'Remove from My List' : 'Add to My List'}
                  onClick={() => void toggleList(id)}
                >
                  {inList ? <Check /> : <Plus />}
                </CircleButton>
                <CircleButton
                  label={liked ? 'Remove like' : 'I like this'}
                  onClick={() => void rate(id, 1)}
                  active={liked}
                >
                  <ThumbsUp className={liked ? 'fill-current' : ''} />
                </CircleButton>
              </>
            )}
            <CircleButton label="More info" onClick={onInfo} className="ml-auto">
              <ChevronDown />
            </CircleButton>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {item.rating ? (
              <span className="font-semibold text-green-400">★ {item.rating.toFixed(1)}</span>
            ) : null}
            {item.maturity && (
              <span className="rounded border border-white/40 px-1 text-xs">
                {MATURITY_LABEL[item.maturity]}
              </span>
            )}
            {titleMeta(item).map((m) => (
              <span key={m} className="text-muted-foreground">
                {m}
              </span>
            ))}
            {item.quality && (
              <span className="rounded border border-white/40 px-1 text-[10px] font-bold">
                {item.quality === '4K' ? '4K' : 'HD'}
              </span>
            )}
          </div>
          {item.genres.length > 0 && (
            <p className="text-xs text-foreground/80">
              {item.genres
                .slice(0, 3)
                .map((g) => GENRE_NAMES[g] ?? g)
                .join(' • ')}
            </p>
          )}
          {!item.inLibrary && (
            <p className="text-xs text-muted-foreground">
              Not in your library. Trailer and details only.
            </p>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function CircleButton({
  children,
  label,
  onClick,
  active,
  className,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-9 place-items-center rounded-full border-2 border-white/50 transition-colors hover:border-white [&_svg]:size-4',
        active && 'border-white bg-white/10',
        className,
      )}
    >
      {children}
    </button>
  );
}
