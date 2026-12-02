'use client';

import { Skeleton } from '@kuchbhi/ui';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Loaded, TitleDetailView } from '@/components/title/title-detail-view';
import { api } from '@/lib/api-client';
import type { RowItem, TitleDetail } from '@/lib/api-types';
import { useInfo } from '@/lib/lists-store';

/** "More info" for any title, opened from cards, rows and the hero. */
export function InfoModal({ autoplay }: { autoplay: boolean }) {
  const target = useInfo((s) => s.open);
  const close = useInfo((s) => s.close);
  const show = useInfo((s) => s.show);
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (target && !d.open) d.showModal();
    if (!target && d.open) d.close();
  }, [target]);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    const load = async () => {
      setData(null);
      setError(null);
      try {
        const loaded: Loaded = target.slug
          ? {
              kind: 'library',
              ...(await api<{ title: TitleDetail; similar: RowItem[] }>(
                `/titles/${encodeURIComponent(target.slug)}`,
              )),
            }
          : {
              kind: 'discover',
              ...(await api<{ title: TitleDetail; inLibrary: string | null }>(
                `/discover/details/${encodeURIComponent(target.tmdbId!)}`,
              )),
            };
        if (cancelled) return;
        setData(loaded);
        ref.current?.scrollTo({ top: 0 });
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [target]);

  const t = data?.title;

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
      aria-label={t?.name ?? 'Title details'}
      className="m-auto mt-8 mb-8 max-h-[calc(100dvh-4rem)] w-[min(96vw,58rem)] overflow-y-auto rounded-xl bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/75 open:animate-in open:fade-in-0 open:zoom-in-95"
    >
      {target && (
        <div className="relative">
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute top-3 right-3 z-20 grid size-10 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
          >
            <X className="size-5" />
          </button>
          {!data && !error && <ModalSkeleton />}
          {error && <p className="p-10 text-center text-muted-foreground">{error}</p>}
          {data && (
            <TitleDetailView
              key={data.title.id ?? data.title.tmdbId}
              data={data}
              autoplay={autoplay}
              onSimilar={(slug) => show({ slug })}
            />
          )}
        </div>
      )}
    </dialog>
  );
}

function ModalSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="space-y-3 p-10">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  );
}
