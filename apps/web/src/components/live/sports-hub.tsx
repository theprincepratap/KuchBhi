'use client';

import { cn, Dialog } from '@kuchbhi/ui';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, MapPin, RefreshCw } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { api } from '@/lib/api-client';

interface Team {
  name: string;
  badge: string | null;
  score: string | null;
}
export interface SportEvent {
  id: string;
  sport: string;
  name: string;
  league: string | null;
  startsAt: string | null;
  status: 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
  statusText: string | null;
  home: Team;
  away: Team;
  venue: string | null;
  thumb: string | null;
  highlightsUrl: string | null;
  hasScorecard: boolean;
}
interface EventsResponse {
  label: string;
  live: SportEvent[];
  upcoming: SportEvent[];
  results: SportEvent[];
  cricketScores: boolean | null;
  updatedAt: string;
}
interface Scorecard {
  innings: {
    title: string;
    total: string;
    batting: {
      name: string;
      dismissal: string;
      r: number;
      b: number;
      fours: number;
      sixes: number;
      sr: string;
    }[];
    bowling: { name: string; o: string; m: number; r: number; w: number; eco: string }[];
  }[];
}

const when = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** Live, upcoming and recent matches; refreshes every 30 s while something is live. */
export function SportsHub({
  sports,
  initialSport,
  isAdmin,
}: {
  sports: { id: string; label: string }[];
  initialSport: string;
  isAdmin: boolean;
}) {
  const [sport, setSport] = useState(initialSport);
  const [open, setOpen] = useState<SportEvent | null>(null);
  const q = useQuery({
    queryKey: ['sports', sport],
    queryFn: () => api<EventsResponse>(`/sports/${sport}/events`),
    refetchInterval: (query) => ((query.state.data?.live.length ?? 0) > 0 ? 30_000 : 5 * 60_000),
    staleTime: 20_000,
  });
  const d = q.data;

  return (
    <section aria-labelledby="sports-h" className="px-4 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="sports-h" className="text-xl font-bold">
          Matches
        </h2>
        {sports.length > 1 && (
          <div
            role="tablist"
            aria-label="Sport"
            className="scrollbar-none flex gap-2 overflow-x-auto"
          >
            {sports.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={sport === s.id}
                type="button"
                onClick={() => setSport(s.id)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-sm',
                  sport === s.id
                    ? 'border-transparent bg-foreground text-background'
                    : 'hover:bg-muted',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => void q.refetch()}
          aria-label="Refresh scores"
          className="ml-auto flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className={cn('size-4', q.isFetching && 'animate-spin')} />
          {d &&
            new Date(d.updatedAt).toLocaleTimeString('en-IN', {
              hour: 'numeric',
              minute: '2-digit',
            })}
        </button>
      </div>

      {sport === 'cricket' && d?.cricketScores === false && isAdmin && (
        <p className="mt-3 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Tip: add a free key from cricketdata.org as{' '}
          <code className="font-mono">CRICKET_API_KEY</code> in .env for live cricket scorecards.
        </p>
      )}

      {q.isLoading && (
        <p className="mt-6 flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading matches…
        </p>
      )}
      {q.isError && (
        <p className="mt-6 text-muted-foreground">Couldn&apos;t load matches right now.</p>
      )}

      {d && (
        <div className="mt-5 space-y-8">
          {d.live.length > 0 && <Group title="Live now" live events={d.live} onOpen={setOpen} />}
          <Group
            title="Upcoming"
            events={d.upcoming}
            onOpen={setOpen}
            empty="No upcoming matches in the next week."
          />
          <Group title="Results" events={d.results} onOpen={setOpen} empty="No recent results." />
        </div>
      )}

      <Dialog
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.name ?? ''}
        description={open?.league ?? undefined}
        className="w-[min(96vw,44rem)]"
      >
        {open && <MatchDetail event={open} />}
      </Dialog>
    </section>
  );
}

function Group({
  title,
  events,
  onOpen,
  live,
  empty,
}: {
  title: string;
  events: SportEvent[];
  onOpen: (e: SportEvent) => void;
  live?: boolean;
  empty?: string;
}) {
  return (
    <div>
      <h3 className="mb-3 flex items-center gap-2 font-semibold">
        {live && <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />}
        {title}
      </h3>
      {events.length ? (
        <ul
          data-row
          className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:-mx-8 sm:px-8"
        >
          {events.map((e) => (
            <li key={e.id} className="w-[19rem] shrink-0 snap-start">
              <MatchCard e={e} onClick={() => onOpen(e)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}

function MatchCard({ e, onClick }: { e: SportEvent; onClick: () => void }) {
  return (
    <button
      type="button"
      data-card
      onClick={onClick}
      className={cn(
        'w-full rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/30 focus-visible:ring-3 focus-visible:ring-white focus-visible:outline-none',
        e.status === 'LIVE' && 'border-red-500/50',
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{e.league ?? e.sport}</span>
        {e.status === 'LIVE' ? (
          <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 font-bold text-white">
            LIVE
          </span>
        ) : e.status === 'CANCELLED' ? (
          <span>Cancelled</span>
        ) : (
          <span>{e.startsAt ? when.format(new Date(e.startsAt)) : ''}</span>
        )}
      </div>
      <TeamLine team={e.home} />
      <TeamLine team={e.away} />
      {e.statusText && (
        <p className="mt-2 truncate text-xs text-muted-foreground">{e.statusText}</p>
      )}
    </button>
  );
}

function TeamLine({ team }: { team: Team }) {
  return (
    <div className="mt-2.5 flex items-center gap-2.5">
      <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-muted">
        {team.badge && (
          <Image
            src={team.badge}
            alt=""
            fill
            sizes="1.75rem"
            className="object-contain"
            unoptimized
          />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{team.name}</span>
      {team.score && <span className="font-mono font-semibold tabular-nums">{team.score}</span>}
    </div>
  );
}

function MatchDetail({ event }: { event: SportEvent }) {
  const q = useQuery({
    queryKey: ['match', event.id],
    queryFn: () =>
      api<{ event: SportEvent; scorecard: Scorecard | null }>(
        `/sports/events/${encodeURIComponent(event.id)}`,
      ),
    refetchInterval: event.status === 'LIVE' ? 30_000 : false,
  });
  const e = q.data?.event ?? event;
  const sc = q.data?.scorecard;
  return (
    <div className="space-y-4">
      {e.thumb && (
        <span className="relative block aspect-video overflow-hidden rounded-lg bg-muted">
          <Image src={e.thumb} alt="" fill sizes="44rem" className="object-cover" unoptimized />
        </span>
      )}
      <div className="rounded-lg bg-muted p-4">
        <TeamLine team={e.home} />
        <TeamLine team={e.away} />
        {e.statusText && <p className="mt-3 text-sm font-medium">{e.statusText}</p>}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {e.startsAt && <span>{when.format(new Date(e.startsAt))}</span>}
        {e.venue && (
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" /> {e.venue}
          </span>
        )}
      </div>
      {q.isLoading && e.hasScorecard && <Loader2 className="size-5 animate-spin" />}
      {sc?.innings.map((inn) => (
        <details
          key={inn.title}
          className="rounded-lg border"
          open={inn === sc.innings[sc.innings.length - 1]}
        >
          <summary className="flex cursor-pointer justify-between gap-3 p-3 font-semibold">
            <span>{inn.title}</span>
            <span className="font-mono">{inn.total}</span>
          </summary>
          <div className="overflow-x-auto px-3 pb-3 text-sm">
            <table className="w-full">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 text-left font-medium">Batter</th>
                  <th className="text-right font-medium">R</th>
                  <th className="text-right font-medium">B</th>
                  <th className="text-right font-medium">4s</th>
                  <th className="text-right font-medium">6s</th>
                  <th className="text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody>
                {inn.batting.map((b) => (
                  <tr key={b.name} className="border-t border-border/50">
                    <td className="py-1.5">
                      {b.name}
                      <span className="block text-xs text-muted-foreground">{b.dismissal}</span>
                    </td>
                    <td className="text-right font-semibold">{b.r}</td>
                    <td className="text-right">{b.b}</td>
                    <td className="text-right">{b.fours}</td>
                    <td className="text-right">{b.sixes}</td>
                    <td className="text-right">{b.sr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="mt-3 w-full">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 text-left font-medium">Bowler</th>
                  <th className="text-right font-medium">O</th>
                  <th className="text-right font-medium">M</th>
                  <th className="text-right font-medium">R</th>
                  <th className="text-right font-medium">W</th>
                  <th className="text-right font-medium">Econ</th>
                </tr>
              </thead>
              <tbody>
                {inn.bowling.map((b) => (
                  <tr key={b.name} className="border-t border-border/50">
                    <td className="py-1.5">{b.name}</td>
                    <td className="text-right">{b.o}</td>
                    <td className="text-right">{b.m}</td>
                    <td className="text-right">{b.r}</td>
                    <td className="text-right font-semibold">{b.w}</td>
                    <td className="text-right">{b.eco}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      {e.highlightsUrl && (
        <a
          href={e.highlightsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 font-semibold text-black"
        >
          Watch highlights <ExternalLink className="size-4" />
        </a>
      )}
    </div>
  );
}
