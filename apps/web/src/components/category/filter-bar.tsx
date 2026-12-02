'use client';

import { cn } from '@kuchbhi/ui';
import { SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { GENRE_NAMES, LANGUAGE_NAMES } from '@/lib/format';

const DECADES = [
  { value: '2020', label: '2020s' },
  { value: '2010', label: '2010s' },
  { value: '2000', label: '2000s' },
  { value: '1990', label: '1990s' },
  { value: '1980', label: '1980s' },
  { value: 'old', label: 'Before 1980' },
];
const SORTS = [
  { value: 'popular', label: 'Popular' },
  { value: 'added', label: 'Recently added' },
  { value: 'rating', label: 'Top rated' },
  { value: 'year', label: 'Newest' },
  { value: 'name', label: 'A–Z' },
];

/** Filters live in the URL, so they're shareable and survive back/forward. */
export function FilterBar({
  genres,
  languages,
  total,
}: {
  genres: string[];
  languages: string[];
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    start(() => router.replace(`${pathname}?${next}`, { scroll: false }));
  };
  const active = ['genre', 'language', 'decade', 'rating', 'kind'].some((k) => params.get(k));

  return (
    <div
      role="search"
      aria-label="Filter titles"
      className={cn('flex flex-wrap items-center gap-2 px-4 sm:px-8', pending && 'opacity-70')}
    >
      <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
      <Select
        label="Genre"
        value={params.get('genre') ?? ''}
        onChange={(v) => set('genre', v)}
        options={genres.map((g) => ({ value: g, label: GENRE_NAMES[g] ?? g }))}
      />
      <Select
        label="Language"
        value={params.get('language') ?? ''}
        onChange={(v) => set('language', v)}
        options={languages.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] ?? l }))}
      />
      <Select
        label="Year"
        value={params.get('decade') ?? ''}
        onChange={(v) => set('decade', v)}
        options={DECADES}
      />
      <Select
        label="Rating"
        value={params.get('rating') ?? ''}
        onChange={(v) => set('rating', v)}
        options={[
          { value: '8', label: '8+ ★' },
          { value: '7', label: '7+ ★' },
          { value: '6', label: '6+ ★' },
        ]}
      />
      <Select
        label="Type"
        value={params.get('kind') ?? ''}
        onChange={(v) => set('kind', v)}
        options={[
          { value: 'MOVIE', label: 'Movies' },
          { value: 'SERIES', label: 'Series' },
          { value: 'SHORT', label: 'Shorts' },
        ]}
      />
      <Select
        label="Sort"
        value={params.get('sort') ?? 'popular'}
        onChange={(v) => set('sort', v)}
        options={SORTS}
        required
      />
      {active && (
        <button
          type="button"
          onClick={() => start(() => router.replace(pathname, { scroll: false }))}
          className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" /> Clear
        </button>
      )}
      <span className="ml-auto text-sm text-muted-foreground" aria-live="polite">
        {total} title{total === 1 ? '' : 's'}
      </span>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'cursor-pointer appearance-none rounded-full border bg-card py-1.5 pr-8 pl-3.5 text-sm transition-colors hover:border-foreground/40',
          value && !required && 'border-foreground bg-foreground text-background',
        )}
      >
        {!required && <option value="">{label}: All</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {required ? `${label}: ${o.label}` : o.label}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs"
      >
        ▾
      </span>
    </label>
  );
}
