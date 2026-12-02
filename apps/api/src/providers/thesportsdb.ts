import type { ProviderInfo } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import { highlightsSearch, type SportEvent } from './sports';
import { BaseProvider } from './types';

/** Our sport ids → TheSportsDB sport names. */
export const SPORTS: Record<string, { name: string; label: string }> = {
  cricket: { name: 'Cricket', label: 'Cricket' },
  football: { name: 'Soccer', label: 'Football' },
  motorsport: { name: 'Motorsport', label: 'F1 & Motorsport' },
  tennis: { name: 'Tennis', label: 'Tennis' },
  basketball: { name: 'Basketball', label: 'Basketball' },
  fighting: { name: 'Fighting', label: 'WWE & Fighting' },
  esports: { name: 'ESports', label: 'Esports' },
};

interface TsdbEvent {
  idEvent: string;
  strEvent: string;
  strSport: string;
  strLeague: string | null;
  strLeagueBadge?: string | null;
  strTimestamp?: string | null;
  dateEvent: string | null;
  strTime: string | null;
  strStatus: string | null;
  strHomeTeam: string | null;
  strAwayTeam: string | null;
  strHomeTeamBadge?: string | null;
  strAwayTeamBadge?: string | null;
  intHomeScore: string | null;
  intAwayScore: string | null;
  strResult?: string | null;
  strVenue: string | null;
  strThumb: string | null;
  strVideo: string | null;
  strPostponed?: string | null;
}

const FINISHED = /^(FT|AET|PEN|AP|Match Finished|Finished|Ended|Final|After)/i;
const NOT_STARTED = /^(NS|Not Started|TBD|Scheduled|)$/i;
const CANCELLED = /^(CANC|PST|ABD|Cancelled|Postponed|Abandoned)/i;

/** TheSportsDB: fixtures, results and live status. Free public key "123" works (limited lists). */
export class TheSportsDbProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'thesportsdb',
    name: 'TheSportsDB',
    license: 'METADATA_ONLY',
    licenseNotes:
      'Fixtures, scores and artwork only (no video). Free public key unless SPORTSDB_API_KEY is set.',
    capabilities: ['live'],
    enabled: true,
  };

  constructor(
    private key: string,
    private cache: Cache,
    private fetchImpl?: typeof fetch,
  ) {
    super();
  }

  private get<T>(path: string, ttl: number): Promise<T> {
    return this.cache.wrap(`tsdb:${path}`, ttl, () =>
      httpJson<T>(`https://www.thesportsdb.com/api/v1/json/${this.key}/${path}`, {
        fetchImpl: this.fetchImpl,
        timeoutMs: 8_000,
        retries: 1,
      }),
    );
  }

  /** Events for a sport from yesterday to `days` ahead. */
  async events(sport: string, days = 3): Promise<SportEvent[]> {
    const s = SPORTS[sport];
    if (!s) return [];
    const dates: string[] = [];
    for (let d = -1; d <= days; d++)
      dates.push(new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10));
    const today = new Date().toISOString().slice(0, 10);
    const lists = await Promise.all(
      dates.map((date) =>
        this.get<{ events: TsdbEvent[] | null }>(
          `eventsday.php?d=${date}&s=${encodeURIComponent(s.name)}`,
          date === today ? TTL.live * 4 : TTL.trending,
        )
          .then((r) => r.events ?? [])
          .catch(() => []),
      ),
    );
    const seen = new Set<string>();
    return lists
      .flat()
      .filter((e) => !seen.has(e.idEvent) && seen.add(e.idEvent))
      .map((e) => this.normalize(e, sport));
  }

  private normalize(e: TsdbEvent, sport: string): SportEvent {
    const startsAt = e.strTimestamp
      ? new Date(
          e.strTimestamp.endsWith('Z') || e.strTimestamp.includes('+')
            ? e.strTimestamp
            : `${e.strTimestamp}Z`,
        ).toISOString()
      : e.dateEvent
        ? `${e.dateEvent}T${e.strTime ?? '00:00:00'}Z`
        : null;
    const st = (e.strStatus ?? '').trim();
    let status: SportEvent['status'] = 'SCHEDULED';
    if (CANCELLED.test(st) || e.strPostponed === 'yes') status = 'CANCELLED';
    else if (FINISHED.test(st)) status = 'COMPLETED';
    else if (!NOT_STARTED.test(st)) status = 'LIVE';
    else if (startsAt && Date.parse(startsAt) < Date.now() - 6 * 3600_000) status = 'COMPLETED'; // stale "NS" from free data
    return {
      id: `thesportsdb:${e.idEvent}`,
      provider: 'thesportsdb',
      sport,
      name: e.strEvent,
      league: e.strLeague,
      leagueBadge: e.strLeagueBadge ?? null,
      startsAt,
      status,
      statusText: e.strResult || (st && !NOT_STARTED.test(st) ? st : null),
      home: {
        name: (e.strHomeTeam ?? '').replace(/ Cricket$/, ''),
        badge: e.strHomeTeamBadge ?? null,
        score: e.intHomeScore,
      },
      away: {
        name: (e.strAwayTeam ?? '').replace(/ Cricket$/, ''),
        badge: e.strAwayTeamBadge ?? null,
        score: e.intAwayScore,
      },
      venue: e.strVenue,
      thumb: e.strThumb,
      highlightsUrl:
        e.strVideo || (status === 'COMPLETED' ? highlightsSearch(e.strEvent, startsAt) : null),
      hasScorecard: false,
    };
  }
}
