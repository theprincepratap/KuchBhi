'use client';

import { Button, cn, Dialog, FieldError, Input, Label, Switch } from '@kuchbhi/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { MATURITY_LABEL } from '@/lib/format';
import { WatchChart } from './watch-chart';

// ---- Overview ------------------------------------------------------------------------

export interface Overview {
  counts: {
    titles: number;
    playable: number;
    users: number;
    profiles: number;
    openReports: number;
    activeProfiles7d: number;
  };
  hours: { last7: number; last30: number };
  daily: { day: string; hours: number }[];
  top: { slug: string; name: string; poster: string | null; hours: number }[];
  providers: {
    id: string;
    name: string;
    healthy: boolean;
    lastError: string | null;
    lastSyncAt: string | null;
  }[];
  library: {
    running: boolean;
    last: {
      startedAt: string;
      ok: boolean | null;
      scan: { added: number; files: number; missing: number } | null;
      enrich: { matched: number; unmatched: number } | null;
    } | null;
    mediaRoot: string | null;
  };
}

const ago = (iso: string | null) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1
    ? 'just now'
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} h ago`
        : `${Math.round(m / 1440)} d ago`;
};

export function OverviewTab({ initial }: { initial: Overview }) {
  const q = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => api<Overview>('/admin/overview'),
    initialData: initial,
    refetchInterval: 30_000,
  });
  const d = q.data;
  const [scanning, setScanning] = useState(false);
  const tiles = [
    { label: 'Watched, last 7 days', value: `${d.hours.last7} h` },
    { label: 'Watched, last 30 days', value: `${d.hours.last30} h` },
    { label: 'Active profiles (7 days)', value: d.counts.activeProfiles7d },
    { label: 'Titles (playable)', value: `${d.counts.titles} (${d.counts.playable})` },
    { label: 'People / profiles', value: `${d.counts.users} / ${d.counts.profiles}` },
    { label: 'Open reports', value: d.counts.openReports, href: '/admin?tab=reports' },
  ];
  return (
    <div className="space-y-8">
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.label} className="rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{t.label}</p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">
              {t.href ? (
                <Link href={t.href} className="hover:underline">
                  {t.value}
                </Link>
              ) : (
                t.value
              )}
            </p>
          </li>
        ))}
      </ul>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-bold">Hours watched per day</h2>
        <p className="mb-3 text-sm text-muted-foreground">Last 14 days, all profiles</p>
        <WatchChart data={d.daily} />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 font-bold">Most watched (30 days)</h2>
          {d.top.length ? (
            <ol className="space-y-2">
              {d.top.map((t, i) => (
                <li key={t.slug} className="flex items-center gap-3">
                  <span className="w-5 text-right text-sm text-muted-foreground tabular-nums">
                    {i + 1}
                  </span>
                  <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-muted">
                    {t.poster && (
                      <Image src={t.poster} alt="" fill sizes="2rem" className="object-cover" />
                    )}
                  </span>
                  <Link
                    href={`/title/${t.slug}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {t.name}
                  </Link>
                  <span className="text-sm tabular-nums">{t.hours} h</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing watched yet.</p>
          )}
        </section>
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Library</h2>
            <Button
              size="sm"
              variant="secondary"
              disabled={scanning || d.library.running}
              onClick={async () => {
                setScanning(true);
                await api('/admin/library/scan', { method: 'POST' }).catch(() => undefined);
                setTimeout(() => {
                  setScanning(false);
                  void q.refetch();
                }, 3000);
              }}
            >
              {scanning || d.library.running ? <Loader2 className="animate-spin" /> : <RefreshCw />}{' '}
              Scan now
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Folder:{' '}
            <code className="font-mono">{d.library.mediaRoot ?? 'not set (MEDIA_ROOT)'}</code>
            <br />
            Last scan: {ago(d.library.last?.startedAt ?? null)}
            {d.library.last?.scan &&
              ` · ${d.library.last.scan.files} files, ${d.library.last.scan.added} new`}
            {d.library.last?.enrich &&
              ` · ${d.library.last.enrich.matched} matched, ${d.library.last.enrich.unmatched} unmatched`}
          </p>
          <h3 className="pt-2 font-semibold">Providers</h3>
          <ul className="space-y-1.5 text-sm">
            {d.providers.map((p) => (
              <li key={p.id} className="flex items-start gap-2">
                {p.healthy ? (
                  <CheckCircle2 className="mt-0.5 size-4 text-green-500" aria-label="Healthy" />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 text-amber-500" aria-label="Problem" />
                )}
                <span className="flex-1">
                  {p.name} <span className="text-muted-foreground">· {ago(p.lastSyncAt)}</span>
                  {p.lastError && (
                    <span className="block text-xs text-amber-400">{p.lastError}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

// ---- Library / titles -----------------------------------------------------------------

interface AdminTitle {
  id: string;
  slug: string;
  name: string;
  year: number | null;
  kind: string;
  maturity: string;
  categories: string[];
  poster: string | null;
  hidden: boolean;
  featured: boolean;
  missing: boolean;
  path: string | null;
  metadata: { status: string; provider: string | null; error: string | null };
}

const STATUS = [
  { id: '', label: 'Recent' },
  { id: 'UNMATCHED', label: 'Unmatched' },
  { id: 'FEATURED', label: 'Featured' },
  { id: 'HIDDEN', label: 'Hidden' },
  { id: 'MISSING', label: 'Missing files' },
];

export function LibraryTab() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [fixing, setFixing] = useState<AdminTitle | null>(null);
  const list = useQuery({
    queryKey: ['admin-titles', q, status],
    queryFn: () =>
      api<{ items: AdminTitle[] }>(
        `/admin/titles?${new URLSearchParams({ q, ...(status ? { status } : {}) })}`,
      ),
  });
  const patch = async (id: string, body: Record<string, unknown>) => {
    await api(`/admin/titles/${id}`, { method: 'PATCH', body });
    await qc.invalidateQueries({ queryKey: ['admin-titles'] });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <span className="sr-only">Search titles</span>
          <Search
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search titles"
            className="h-9 w-56 pl-9"
          />
        </label>
        {STATUS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={status === s.id}
            onClick={() => setStatus(s.id)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm',
              status === s.id
                ? 'border-transparent bg-foreground text-background'
                : 'hover:bg-muted',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      {list.isLoading && <Loader2 className="size-5 animate-spin" />}
      <ul className="divide-y rounded-xl border">
        {list.data?.items.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 p-3">
            <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-muted">
              {t.poster && (
                <Image src={t.poster} alt="" fill sizes="2.5rem" className="object-cover" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <Link href={`/title/${t.slug}`} className="font-semibold hover:underline">
                {t.name}{' '}
                {t.year && <span className="font-normal text-muted-foreground">({t.year})</span>}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                {t.path ?? 'catalog title'} · {t.metadata.status.toLowerCase()}
                {t.metadata.provider && ` via ${t.metadata.provider}`}
                {t.missing && ' · file missing'}
              </p>
            </div>
            <select
              value={t.maturity}
              onChange={(e) => void patch(t.id, { maturity: e.target.value })}
              aria-label={`Rating for ${t.name}`}
              className="rounded-md border bg-muted px-2 py-1 text-sm"
            >
              {Object.entries(MATURITY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant={t.featured ? 'brand' : 'ghost'}
              onClick={() => void patch(t.id, { featured: !t.featured })}
              aria-pressed={t.featured}
              title="Feature on the home hero"
            >
              <Star className={t.featured ? 'fill-current' : ''} />{' '}
              <span className="sr-only">Feature</span>
            </Button>
            <Button
              size="sm"
              variant={t.hidden ? 'secondary' : 'ghost'}
              onClick={() => void patch(t.id, { hidden: !t.hidden })}
              aria-pressed={t.hidden}
              title="Hide from everyone"
            >
              <EyeOff /> {t.hidden ? 'Hidden' : <span className="sr-only">Hide</span>}
            </Button>
            {t.maturity !== 'ADULT_18_PLUS' && (
              <Button size="sm" variant="secondary" onClick={() => setFixing(t)}>
                Fix match
              </Button>
            )}
          </li>
        ))}
        {list.data && !list.data.items.length && (
          <li className="p-6 text-center text-sm text-muted-foreground">No titles here.</li>
        )}
      </ul>
      <FixMatch
        title={fixing}
        onClose={() => setFixing(null)}
        onDone={() => void qc.invalidateQueries({ queryKey: ['admin-titles'] })}
      />
    </div>
  );
}

function FixMatch({
  title,
  onClose,
  onDone,
}: {
  title: AdminTitle | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [provider, setProvider] = useState<'tmdb' | 'anilist'>('tmdb');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const kind = title?.kind === 'SERIES' ? 'tv' : 'movie';
  const query = q || title?.name || '';
  const results = useQuery({
    queryKey: ['match-search', provider, query, kind],
    queryFn: () =>
      api<{
        items: {
          id: string;
          name: string;
          year: number | null;
          poster: string | null;
          overview: string;
        }[];
      }>(`/admin/match-search?${new URLSearchParams({ provider, q: query, kind })}`),
    enabled: !!title && query.length > 0,
  });
  return (
    <Dialog
      open={!!title}
      onClose={onClose}
      title={`Fix match: ${title?.name ?? ''}`}
      description="Pick the right title. Poster, cast, episodes and ratings update from it."
      className="w-[min(96vw,40rem)]"
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as 'tmdb' | 'anilist')}
            aria-label="Source"
            className="rounded-md border bg-muted px-2 text-sm"
          >
            <option value="tmdb">TMDB</option>
            <option value="anilist">AniList (anime)</option>
          </select>
          <Input
            defaultValue={title?.name}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search"
            className="h-10"
          />
        </div>
        <FieldError>{error}</FieldError>
        <ul className="max-h-96 space-y-1 overflow-y-auto">
          {results.isLoading && <Loader2 className="size-5 animate-spin" />}
          {results.data?.items.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={!!busy}
                onClick={async () => {
                  setBusy(r.id);
                  setError(null);
                  try {
                    await api(`/admin/titles/${title!.id}/match`, {
                      method: 'POST',
                      body: { provider, id: provider === 'tmdb' ? r.id : r.id },
                    });
                    onDone();
                    onClose();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setBusy(null);
                  }
                }}
                className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
              >
                <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-muted">
                  {r.poster && (
                    <Image src={r.poster} alt="" fill sizes="2.5rem" className="object-cover" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{r.name}</span>{' '}
                  {r.year && <span className="text-muted-foreground">({r.year})</span>}
                  <span className="line-clamp-2 block text-xs text-muted-foreground">
                    {r.overview}
                  </span>
                </span>
                {busy === r.id && <Loader2 className="size-4 animate-spin" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

// ---- Reports ---------------------------------------------------------------------------

const REASON: Record<string, string> = {
  BROKEN: "Doesn't play",
  SUBTITLES: 'Subtitles / audio',
  WRONG_INFO: 'Wrong details',
  WRONG_RATING: 'Wrong age rating',
  OTHER: 'Other',
};

export function ReportsTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const list = useQuery({
    queryKey: ['admin-reports', status],
    queryFn: () =>
      api<{
        reports: {
          id: string;
          reason: string;
          note: string | null;
          status: string;
          createdAt: string;
          by: string;
          title: { id: string; slug: string; name: string; hidden: boolean } | null;
        }[];
      }>(`/admin/reports?status=${status}`),
  });
  const set = async (id: string, s: string) => {
    await api(`/admin/reports/${id}`, { method: 'PATCH', body: { status: s } });
    await qc.invalidateQueries({ queryKey: ['admin-reports'] });
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(['OPEN', 'RESOLVED', 'DISMISSED'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm capitalize',
              status === s ? 'border-transparent bg-foreground text-background' : 'hover:bg-muted',
            )}
          >
            {s.toLowerCase()}
          </button>
        ))}
      </div>
      <ul className="divide-y rounded-xl border">
        {list.data?.reports.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {r.title ? (
                  <Link href={`/title/${r.title.slug}`} className="hover:underline">
                    {r.title.name}
                  </Link>
                ) : (
                  'Deleted title'
                )}
                <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-normal">
                  {REASON[r.reason] ?? r.reason}
                </span>
              </p>
              <p className="text-sm text-muted-foreground">
                {r.by} · {new Date(r.createdAt).toLocaleString('en-IN')}
                {r.note && ` · “${r.note}”`}
              </p>
            </div>
            {r.title && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await api(`/admin/titles/${r.title!.id}`, {
                    method: 'PATCH',
                    body: { hidden: !r.title!.hidden },
                  });
                  void qc.invalidateQueries({ queryKey: ['admin-reports'] });
                }}
              >
                <EyeOff /> {r.title.hidden ? 'Unhide title' : 'Hide title'}
              </Button>
            )}
            {status === 'OPEN' ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => void set(r.id, 'RESOLVED')}>
                  Resolved
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void set(r.id, 'DISMISSED')}>
                  Dismiss
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => void set(r.id, 'OPEN')}>
                Reopen
              </Button>
            )}
          </li>
        ))}
        {list.data && !list.data.reports.length && (
          <li className="p-6 text-center text-sm text-muted-foreground">
            No {status.toLowerCase()} reports.
          </li>
        )}
      </ul>
    </div>
  );
}

// ---- Categories ------------------------------------------------------------------------

interface AdminCategory {
  slug: string;
  name: string;
  description: string | null;
  icon: string;
  gradient: [string, string];
  order: number;
  visible: boolean;
  kidsSafe: boolean;
  requiresAdult: boolean;
  libraryFolders: string[];
  titles: number;
}

export function CategoriesTab() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => api<{ categories: AdminCategory[] }>('/admin/categories'),
  });
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const cats = list.data?.categories ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-categories'] });
  const move = async (i: number, d: -1 | 1) => {
    const next = [...cats];
    const [c] = next.splice(i, 1);
    next.splice(i + d, 0, c!);
    await api('/admin/categories/reorder', {
      method: 'POST',
      body: { slugs: next.map((x) => x.slug) },
    });
    await refresh();
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Order, names and visibility of the home-screen categories.
        </p>
        <Button size="sm" variant="brand" onClick={() => setEditing('new')}>
          Add category
        </Button>
      </div>
      <ul className="divide-y rounded-xl border">
        {cats.map((c, i) => (
          <li key={c.slug} className="flex items-center gap-3 p-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-lg text-xl"
              style={{
                backgroundImage: `linear-gradient(135deg, ${c.gradient[0]}, ${c.gradient[1]})`,
              }}
              aria-hidden
            >
              {c.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {c.name}
                {c.requiresAdult && (
                  <span className="ml-2 rounded bg-rose-900 px-1.5 text-xs">18+ only</span>
                )}
                {c.kidsSafe && (
                  <span className="ml-2 rounded bg-green-900 px-1.5 text-xs">Kids</span>
                )}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {c.titles} titles · folders: {c.libraryFolders.join(', ') || 'none'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="hidden sm:inline">Visible</span>
              <Switch
                checked={c.visible}
                onCheckedChange={async (v) => {
                  await api(`/admin/categories/${c.slug}`, {
                    method: 'PATCH',
                    body: { visible: v },
                  });
                  await refresh();
                }}
                aria-label={`${c.name} visible`}
              />
            </label>
            <Button
              size="icon"
              variant="ghost"
              disabled={i === 0}
              onClick={() => void move(i, -1)}
              aria-label={`Move ${c.name} up`}
            >
              <ArrowUp />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={i === cats.length - 1}
              onClick={() => void move(i, 1)}
              aria-label={`Move ${c.name} down`}
            >
              <ArrowDown />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>
              Edit
            </Button>
          </li>
        ))}
      </ul>
      <CategoryEditor
        value={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void refresh()}
      />
    </div>
  );
}

function CategoryEditor({
  value,
  onClose,
  onSaved,
}: {
  value: AdminCategory | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = value === 'new';
  const c = value && value !== 'new' ? value : null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get('name')),
      description: String(f.get('description') || '') || null,
      icon: String(f.get('icon')),
      gradient: [String(f.get('from')), String(f.get('to'))],
      ...(isNew ? { slug: String(f.get('slug')), libraryFolders: [String(f.get('slug'))] } : {}),
    };
    setBusy(true);
    setError(null);
    try {
      await api(isNew ? '/admin/categories' : `/admin/categories/${c!.slug}`, {
        method: isNew ? 'POST' : 'PATCH',
        body,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={!!value} onClose={onClose} title={isNew ? 'Add category' : `Edit ${c?.name}`}>
      {value && (
        <form key={c?.slug ?? 'new'} onSubmit={submit} className="space-y-3">
          {isNew && (
            <div className="space-y-1.5">
              <Label htmlFor="cat-slug">Slug (also the media folder name)</Label>
              <Input
                id="cat-slug"
                name="slug"
                required
                pattern="[a-z0-9-]{2,30}"
                placeholder="bhojpuri"
              />
            </div>
          )}
          <div className="grid grid-cols-[1fr_5rem] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Name</Label>
              <Input id="cat-name" name="name" required maxLength={40} defaultValue={c?.name} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-icon">Icon</Label>
              <Input
                id="cat-icon"
                name="icon"
                required
                maxLength={8}
                defaultValue={c?.icon ?? '🎬'}
                className="text-center"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">Description</Label>
            <Input
              id="cat-desc"
              name="description"
              maxLength={120}
              defaultValue={c?.description ?? ''}
            />
          </div>
          <div className="flex items-center gap-4">
            <Label className="flex items-center gap-2">
              Colours{' '}
              <input
                type="color"
                name="from"
                defaultValue={c?.gradient[0] ?? '#e11d48'}
                className="h-9 w-12 rounded"
              />
            </Label>
            <input
              type="color"
              name="to"
              defaultValue={c?.gradient[1] ?? '#f97316'}
              aria-label="Second colour"
              className="h-9 w-12 rounded"
            />
          </div>
          <FieldError>{error}</FieldError>
          <div className="flex gap-2">
            <Button type="submit" variant="brand" className="flex-1" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Save
            </Button>
            {c && !c.requiresAdult && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={async () => {
                  try {
                    await api(`/admin/categories/${c.slug}`, { method: 'DELETE' });
                    onSaved();
                    onClose();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                <Trash2 /> Delete
              </Button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}

// ---- Activity ----------------------------------------------------------------------------

export function ActivityTab() {
  const list = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () =>
      api<{
        logs: { id: string; at: string; actor: string; action: string; target: string | null }[];
      }>('/admin/audit'),
  });
  return (
    <ul className="divide-y rounded-xl border text-sm">
      {list.data?.logs.map((l) => (
        <li key={l.id} className="flex flex-wrap gap-x-3 gap-y-0.5 p-3">
          <span className="w-40 shrink-0 text-muted-foreground tabular-nums">
            {new Date(l.at).toLocaleString('en-IN')}
          </span>
          <span className="font-medium">{l.actor}</span>
          <code className="font-mono text-xs text-muted-foreground">{l.action}</code>
        </li>
      ))}
      {list.isLoading && (
        <li className="p-4">
          <Loader2 className="size-4 animate-spin" />
        </li>
      )}
    </ul>
  );
}
