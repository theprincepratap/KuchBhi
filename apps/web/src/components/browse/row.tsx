'use client';

import { cn } from '@kuchbhi/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Row as RowData } from '@/lib/api-types';
import { TitleCard } from './title-card';

export function Row({ row, autoplayPreviews }: { row: RowData; autoplayPreviews: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8,
    });
  }, []);

  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update]);

  const page = (dir: 1 | -1) =>
    scroller.current?.scrollBy({
      left: dir * scroller.current.clientWidth * 0.85,
      behavior: 'smooth',
    });
  const headingId = `row-${row.id}`;

  return (
    <section aria-labelledby={headingId} className="group/row relative" data-row>
      <div className="mb-2 flex items-baseline gap-3 px-4 sm:px-8">
        <h2 id={headingId} className="text-lg font-bold sm:text-xl">
          {row.title}
        </h2>
        {row.href && (
          <Link
            href={row.href}
            className="text-sm text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100"
          >
            See all ›
          </Link>
        )}
      </div>
      <div className="relative">
        <div
          ref={scroller}
          onScroll={update}
          className={cn(
            'scrollbar-none flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 py-1 sm:scroll-px-8 sm:gap-3 sm:px-8',
            row.style === 'top10' && 'gap-1 sm:gap-2',
          )}
        >
          {row.items.map((item, i) => (
            <TitleCard
              key={item.key}
              item={item}
              variant={row.style}
              rank={i + 1}
              autoplayPreviews={autoplayPreviews}
            />
          ))}
        </div>
        {!edges.start && <Arrow side="left" onClick={() => page(-1)} />}
        {!edges.end && <Arrow side="right" onClick={() => page(1)} />}
      </div>
    </section>
  );
}

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      onClick={onClick}
      className={cn(
        'absolute inset-y-1 z-10 hidden w-10 items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-black/70 sm:flex',
        side === 'left' ? 'left-0 rounded-r-md' : 'right-0 rounded-l-md',
      )}
    >
      {side === 'left' ? <ChevronLeft className="size-7" /> : <ChevronRight className="size-7" />}
    </button>
  );
}
