export interface PlayInfo {
  /** Live TV: no seeking, no progress. */
  live?: boolean;
  title: {
    id: string;
    slug: string;
    name: string;
    kind: string;
    maturity: string;
    backdrop: string | null;
    logo: string | null;
  };
  episode: { season: number; number: number; name: string } | null;
  next: { season: number; number: number; name: string; stillUrl: string | null } | null;
  source: { mode: 'direct' | 'hls' | 'embed'; url: string };
  durationSec: number;
  quality: string;
  qualities: { id: string; label: string }[];
  audio: number;
  audioTracks: { index: number; lang: string | null; label: string }[];
  subtitles: { id: string; lang: string; label: string; url: string }[];
  preferredSubtitle: string | null;
  autoplayNext: boolean;
  markers: {
    introStart: number | null;
    introEnd: number | null;
    recapEnd: number | null;
    creditsStart: number | null;
  };
  startAt: number;
}
