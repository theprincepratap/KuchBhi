import type { ProviderInfo } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { httpJson } from '../lib/http';
import { highlightsSearch, type Scorecard, type SportEvent } from './sports';
import { BaseProvider } from './types';

interface CdMatch {
  id: string;
  name: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  teams?: string[];
  teamInfo?: { name: string; shortname?: string; img?: string }[];
  score?: { r: number; w: number; o: number; inning: string }[];
  matchStarted?: boolean;
  matchEnded?: boolean;
}

/**
 * CricketData.org (CricAPI): live cricket scores and scorecards. Needs a free key from
 * cricketdata.org (CRICKET_API_KEY). Free tier: ~100 requests/day, so results are cached.
 */
export class CricketDataProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'cricketdata',
    name: 'CricketData.org',
    license: 'METADATA_ONLY',
    licenseNotes: 'Live scores and scorecards (no video). Your own API key.',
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

  private get<T>(path: string, params: Record<string, string>, ttl: number): Promise<T> {
    const qs = new URLSearchParams({ apikey: this.key, ...params });
    return this.cache.wrap(`cricapi:${path}?${new URLSearchParams(params)}`, ttl, async () => {
      const res = await httpJson<{ status: string; reason?: string; data: T }>(
        `https://api.cricapi.com/v1/${path}?${qs}`,
        { fetchImpl: this.fetchImpl, timeoutMs: 12_000 },
      );
      if (res.status !== 'success') throw new Error(`CricketData: ${res.reason ?? res.status}`);
      return res.data;
    });
  }

  async current(): Promise<SportEvent[]> {
    // 2 minutes: keeps a whole match day well inside the free daily quota.
    const data = await this.get<CdMatch[]>('currentMatches', { offset: '0' }, 120);
    return (data ?? []).map((m) => this.normalize(m));
  }

  private normalize(m: CdMatch): SportEvent {
    const [a, b] = m.teams ?? ['', ''];
    const info = (n?: string) => m.teamInfo?.find((t) => t.name === n);
    const scoreFor = (team?: string) =>
      (m.score ?? [])
        .filter((s) => team && s.inning.toLowerCase().startsWith(team.toLowerCase()))
        .map((s) => `${s.r}/${s.w} (${s.o})`)
        .join(' & ') || null;
    const status: SportEvent['status'] = m.matchEnded
      ? 'COMPLETED'
      : m.matchStarted
        ? 'LIVE'
        : 'SCHEDULED';
    return {
      id: `cricketdata:${m.id}`,
      provider: 'cricketdata',
      sport: 'cricket',
      name: m.name,
      league: m.matchType ? m.matchType.toUpperCase() : null,
      leagueBadge: null,
      startsAt: m.dateTimeGMT ? `${m.dateTimeGMT.replace(/Z?$/, '')}Z` : null,
      status,
      statusText: m.status ?? null,
      home: { name: a ?? '', badge: info(a)?.img ?? null, score: scoreFor(a) },
      away: { name: b ?? '', badge: info(b)?.img ?? null, score: scoreFor(b) },
      venue: m.venue ?? null,
      thumb: null,
      highlightsUrl:
        status === 'COMPLETED' ? highlightsSearch(m.name, m.dateTimeGMT ?? null) : null,
      hasScorecard: status !== 'SCHEDULED',
    };
  }

  async scorecard(id: string): Promise<Scorecard> {
    const d = await this.get<{
      scorecard?: {
        inning: string;
        batting: {
          batsman: { name: string };
          'dismissal-text'?: string;
          r: number;
          b: number;
          '4s': number;
          '6s': number;
          sr: number;
        }[];
        bowling: {
          bowler: { name: string };
          o: number;
          m: number;
          r: number;
          w: number;
          eco: number;
        }[];
      }[];
      score?: { r: number; w: number; o: number; inning: string }[];
    }>('match_scorecard', { id }, TTL.live * 4);
    return {
      innings: (d.scorecard ?? []).map((inn) => {
        const total = d.score?.find((s) => s.inning === inn.inning);
        return {
          title: inn.inning,
          total: total ? `${total.r}/${total.w} (${total.o} ov)` : '',
          batting: inn.batting.map((x) => ({
            name: x.batsman.name,
            dismissal: x['dismissal-text'] ?? 'not out',
            r: x.r,
            b: x.b,
            fours: x['4s'],
            sixes: x['6s'],
            sr: String(x.sr),
          })),
          bowling: inn.bowling.map((x) => ({
            name: x.bowler.name,
            o: String(x.o),
            m: x.m,
            r: x.r,
            w: x.w,
            eco: String(x.eco),
          })),
        };
      }),
    };
  }
}
