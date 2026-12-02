/** Shared shape for sports fixtures from any provider. */
export interface SportEvent {
  id: string; // "<provider>:<id>"
  provider: string;
  sport: string; // "cricket" | "football" | ...
  name: string;
  league: string | null;
  leagueBadge: string | null;
  startsAt: string | null; // ISO
  status: 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
  statusText: string | null; // "1st innings", "HT", "India won by 6 wkts"
  home: { name: string; badge: string | null; score: string | null };
  away: { name: string; badge: string | null; score: string | null };
  venue: string | null;
  thumb: string | null;
  highlightsUrl: string | null;
  hasScorecard: boolean;
}

export interface Scorecard {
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

/** YouTube search for highlights: no API key, opens on youtube.com. */
export function highlightsSearch(name: string, date: string | null) {
  const q = `${name} highlights ${date ? new Date(date).getFullYear() : ''}`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
