import { sign, verifySignature } from '../lib/sign';

/**
 * Playback URLs are relative (/api/v1/...), so they work on whatever address the viewer
 * used (localhost, LAN IP, Tailscale name) and Chromecast receives a reachable absolute URL.
 * Each is signed and expires; stream routes need no session cookie.
 */
export const STREAM_TTL_MS = 8 * 60 * 60 * 1000;

function signed(path: string, value: string, extra: Record<string, string> = {}) {
  const exp = Date.now() + STREAM_TTL_MS;
  const qs = new URLSearchParams({ ...extra, exp: String(exp), sig: sign(value, exp) });
  return `${path}?${qs}`;
}

export const localFileUrl = (ref: string) =>
  signed('/api/v1/stream/local', `local:${ref}`, { ref });
export const hlsUrl = (jobId: string) =>
  signed(`/api/v1/stream/hls/${jobId}/index.m3u8`, `hls:${jobId}`);
export const subtitleUrl = (ref: string, track: string) =>
  signed('/api/v1/stream/subtitle', `sub:${ref}#${track}`, { ref, track });

export function checkSigned(value: string, q: { exp?: string; sig?: string }): boolean {
  return !!q.sig && verifySignature(value, Number(q.exp), q.sig);
}

/** Query string to append to HLS segment URLs inside a playlist. */
export function hlsSegmentQuery(jobId: string, exp: string, sig: string) {
  return `exp=${encodeURIComponent(exp)}&sig=${encodeURIComponent(sig)}`;
}

export { sign };
