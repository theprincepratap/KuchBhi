'use client';

import { cn } from '@kuchbhi/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Clock, Loader2, Mic, MicOff, Search, User, X } from 'lucide-react';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Row } from '@/components/browse/row';
import { TitleCard } from '@/components/browse/title-card';
import { api } from '@/lib/api-client';
import type { RowItem } from '@/lib/api-types';
import { GENRE_NAMES, LANGUAGE_NAMES } from '@/lib/format';
import { useInfo } from '@/lib/lists-store';

type Card = RowItem & { id: string; languages: string[] };
type SearchResult = {
  query: string;
  titles: Card[];
  people: { name: string; count: number }[];
  discover: {
    tmdbId: string;
    kind: string;
    name: string;
    year: number | null;
    overview: string;
    genres: string[];
    rating: number | null;
    images: RowItem['images'];
  }[];
};
type Suggestion =
  | {
      type: 'title';
      slug: string;
      name: string;
      year: number | null;
      kind: string;
      poster: string | null;
    }
  | { type: 'person'; name: string; count: number };

const KINDS = [
  { id: '', label: 'All' },
  { id: 'MOVIE', label: 'Movies' },
  { id: 'SERIES', label: 'Series' },
  { id: 'SHORT', label: 'Shorts' },
];

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function SearchClient({
  initialRecent,
  popular,
  autoplay,
  kids,
}: {
  initialRecent: string[];
  popular: RowItem[];
  autoplay: boolean;
  kids: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const show = useInfo((s) => s.show);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const [q, setQ] = useState(params.get('q') ?? '');
  const [kind, setKind] = useState(params.get('kind') ?? '');
  const [genre, setGenre] = useState(params.get('genre') ?? '');
  const [language, setLanguage] = useState(params.get('language') ?? '');
  const [recent, setRecent] = useState(initialRecent);
  const [openSuggest, setOpenSuggest] = useState(false);
  const [active, setActive] = useState(-1);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  // false on the server, real value after hydration (no mismatch).
  const voiceSupported = useSyncExternalStore(
    () => () => undefined,
    () => 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window,
    () => false,
  );

  const dq = useDebounced(q.trim(), 200);
  const filters = new URLSearchParams({ q: dq });
  if (kind) filters.set('kind', kind);
  if (genre) filters.set('genre', genre);
  if (language) filters.set('language', language);

  const results = useQuery({
    queryKey: ['search', filters.toString()],
    queryFn: () => api<SearchResult>(`/search?${filters}`),
    enabled: dq.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const suggest = useQuery({
    queryKey: ['suggest', dq],
    queryFn: () =>
      api<{ suggestions: Suggestion[] }>(`/search/suggest?q=${encodeURIComponent(dq)}`),
    enabled: dq.length > 0 && openSuggest,
    staleTime: 30_000,
  });

  // Keep the URL in sync (shareable, survives back/forward).
  useEffect(() => {
    const next = new URLSearchParams();
    if (dq) next.set('q', dq);
    if (kind) next.set('kind', kind);
    if (genre) next.set('genre', genre);
    if (language) next.set('language', language);
    const url = next.size ? `${pathname}?${next}` : pathname;
    router.replace(url, { scroll: false });
  }, [dq, kind, genre, language, pathname, router]);

  useEffect(() => inputRef.current?.focus(), []);

  const remember = (term: string) => {
    const t = term.trim();
    if (!t) return;
    setRecent((r) => [t, ...r.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 10));
    void api('/search/recent', { method: 'POST', body: { q: t } }).catch(() => undefined);
  };

  const pick = (s: Suggestion) => {
    setOpenSuggest(false);
    setActive(-1);
    if (s.type === 'title') {
      remember(q);
      show({ slug: s.slug });
    } else {
      setQ(s.name);
      remember(s.name);
    }
  };

  const suggestions = suggest.data?.suggestions ?? [];

  const startVoice = () => {
    const W = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ');
      setQ(text);
      if (e.results[e.results.length - 1]?.isFinal) remember(text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const data = dq ? results.data : undefined;
  const genres = [...new Set((data?.titles ?? []).flatMap((t) => t.genres))].sort();
  const languages = [...new Set((data?.titles ?? []).flatMap((t) => t.languages))].sort();

  return (
    <div>
      <div className="relative mx-auto max-w-3xl">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (active >= 0 && suggestions[active]) pick(suggestions[active]);
            else {
              setOpenSuggest(false);
              remember(q);
            }
          }}
          className="flex items-center gap-2 rounded-xl border bg-card px-4 focus-within:ring-2 focus-within:ring-ring"
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpenSuggest(true);
              setActive(-1);
            }}
            onFocus={() => setOpenSuggest(true)}
            onBlur={() => setTimeout(() => setOpenSuggest(false), 150)}
            onKeyDown={(e) => {
              if (!openSuggest || !suggestions.length) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, suggestions.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, -1));
              } else if (e.key === 'Escape') setOpenSuggest(false);
            }}
            placeholder={kids ? 'Search cartoons and shows' : 'Titles, people, genres'}
            aria-label="Search"
            role="combobox"
            aria-expanded={openSuggest && suggestions.length > 0}
            aria-controls={listId}
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            enterKeyHint="search"
            className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
          />
          {results.isFetching && dq && (
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Searching" />
          )}
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="rounded-full p-1.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          )}
          {voiceSupported && (
            <>
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'hi-IN')}
                aria-label="Voice language"
                className="hidden rounded-md bg-transparent text-xs text-muted-foreground sm:block"
              >
                <option value="en-IN">EN</option>
                <option value="hi-IN">हिं</option>
              </select>
              <button
                type="button"
                onClick={startVoice}
                disabled={listening}
                aria-label={listening ? 'Listening…' : 'Search by voice'}
                className={cn(
                  'rounded-full p-2',
                  listening
                    ? 'animate-pulse bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {listening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
              </button>
            </>
          )}
        </form>

        {openSuggest && suggestions.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border bg-card py-1 shadow-2xl"
          >
            {suggestions.map((s, i) => (
              <li
                key={s.type === 'title' ? s.slug : `p:${s.name}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-3 px-3 py-2',
                  i === active && 'bg-muted',
                )}
              >
                {s.type === 'title' ? (
                  <>
                    <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-muted">
                      {s.poster && (
                        <Image src={s.poster} alt="" fill sizes="2rem" className="object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {[s.year, s.kind === 'SERIES' ? 'Series' : null].filter(Boolean).join(' · ')}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="grid size-8 place-items-center rounded-full bg-muted">
                      <User className="size-4" />
                    </span>
                    <span className="flex-1">{s.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {s.count} title{s.count === 1 ? '' : 's'}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {!dq && (
        <div className="mx-auto mt-8 max-w-3xl">
          {recent.length > 0 && (
            <section aria-labelledby="recent-h">
              <div className="flex items-center justify-between">
                <h2 id="recent-h" className="text-sm font-semibold text-muted-foreground uppercase">
                  Recent searches
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setRecent([]);
                    void api('/search/recent', { method: 'DELETE' });
                  }}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {recent.map((r) => (
                  <li key={r}>
                    <button
                      type="button"
                      onClick={() => setQ(r)}
                      className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm hover:bg-muted"
                    >
                      <Clock className="size-3.5 text-muted-foreground" /> {r}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {!dq && popular.length > 0 && (
        <section aria-labelledby="popular-h" className="mt-10">
          <h2 id="popular-h" className="mb-4 text-xl font-bold">
            Popular in your library
          </h2>
          <ul
            data-row
            className="grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-3 sm:gap-x-3 lg:grid-cols-4 xl:grid-cols-6"
          >
            {popular.map((t) => (
              <li key={t.key}>
                <TitleCard item={t} fluid autoplayPreviews={autoplay} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {dq && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => setKind(k.id)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm',
                  kind === k.id
                    ? 'border-transparent bg-foreground text-background'
                    : 'hover:bg-muted',
                )}
              >
                {k.label}
              </button>
            ))}
            {(genres.length > 0 || genre) && (
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                aria-label="Genre"
                className="rounded-full border bg-card px-3 py-1.5 text-sm"
              >
                <option value="">Any genre</option>
                {[...new Set([...genres, ...(genre ? [genre] : [])])].map((g) => (
                  <option key={g} value={g}>
                    {GENRE_NAMES[g] ?? g}
                  </option>
                ))}
              </select>
            )}
            {(languages.length > 0 || language) && (
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Language"
                className="rounded-full border bg-card px-3 py-1.5 text-sm"
              >
                <option value="">Any language</option>
                {[...new Set([...languages, ...(language ? [language] : [])])].map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGE_NAMES[l] ?? l}
                  </option>
                ))}
              </select>
            )}
          </div>

          {data && data.people.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2" aria-label="People">
              {data.people.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setQ(p.name);
                    remember(p.name);
                  }}
                  className="flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm hover:bg-secondary"
                >
                  <User className="size-4" /> {p.name}{' '}
                  <span className="text-muted-foreground">· {p.count}</span>
                </button>
              ))}
            </div>
          )}

          <section aria-live="polite" className="mt-6">
            {data && data.titles.length > 0 && (
              <>
                <h2 className="mb-4 text-lg font-semibold">
                  {data.titles.length} result{data.titles.length === 1 ? '' : 's'} in your library
                </h2>
                <ul
                  data-row
                  className="grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-3 sm:gap-x-3 lg:grid-cols-4 xl:grid-cols-6"
                >
                  {data.titles.map((t) => (
                    <li key={t.id} onClickCapture={() => remember(q)}>
                      <TitleCard
                        item={{ ...t, key: `t:${t.id}`, tmdbId: null, inLibrary: true }}
                        fluid
                        autoplayPreviews={autoplay}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {data && data.titles.length === 0 && (
              <p className="py-10 text-center text-muted-foreground">
                Nothing in your library matches “{data.query}”.
                {kids ? '' : ' Try different spelling, or check the titles below.'}
              </p>
            )}
          </section>

          {data && data.discover.length > 0 && (
            <div className="-mx-4 mt-10 sm:-mx-8">
              <Row
                row={{
                  id: 'search-discover',
                  title: 'Not in your library',
                  style: 'poster',
                  items: data.discover.map((d) => ({
                    key: `tmdb:${d.tmdbId}`,
                    slug: null,
                    tmdbId: d.tmdbId,
                    kind: d.kind,
                    name: d.name,
                    year: d.year,
                    overview: d.overview,
                    genres: d.genres,
                    rating: d.rating,
                    maturity: null,
                    runtimeMinutes: null,
                    seasonCount: 0,
                    images: d.images,
                    trailer: null,
                    playable: false,
                    inLibrary: false,
                    quality: null,
                  })),
                }}
                autoplayPreviews={autoplay}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  }) => void;
  onend: () => void;
  onerror: () => void;
  start: () => void;
}
