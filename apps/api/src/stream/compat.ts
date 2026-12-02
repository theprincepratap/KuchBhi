/** Decide whether a browser can play a file as-is, or it needs repackaging / converting. */

const DIRECT_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'webm', 'mov,mp4,m4a,3gp,3g2,mj2']);
const DIRECT_VIDEO = new Set(['h264', 'vp8', 'vp9', 'av1']);
const DIRECT_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);

export interface MediaInfo {
  ref: string;
  container?: string | null;
  videoCodec?: string | null;
  height?: number | null;
  audioTracks?: { codec?: string | null }[];
}

export type Plan =
  { mode: 'direct' } | { mode: 'hls'; video: 'copy' | 'transcode'; height: number | null };

export const QUALITIES = [
  { id: '1080', height: 1080, bitrate: '6M' },
  { id: '720', height: 720, bitrate: '3M' },
  { id: '480', height: 480, bitrate: '1500k' },
] as const;

export function planPlayback(m: MediaInfo, opts: { quality?: string; audio?: number } = {}): Plan {
  const ext = m.ref.split('.').pop()?.toLowerCase() ?? '';
  const container = (m.container ?? ext).toLowerCase();
  const containerOk =
    DIRECT_CONTAINERS.has(container) || ['mp4', 'm4v', 'mov', 'webm'].includes(ext);
  // Without probe data, trust the extension for MP4/WebM.
  const videoOk = m.videoCodec
    ? DIRECT_VIDEO.has(m.videoCodec)
    : ['mp4', 'm4v', 'webm'].includes(ext);
  const audioOk = (m.audioTracks ?? []).every((a) => !a.codec || DIRECT_AUDIO.has(a.codec));
  const wantsQuality = QUALITIES.find((q) => q.id === opts.quality);
  const wantsOtherAudio = (opts.audio ?? 0) > 0 && (m.audioTracks?.length ?? 0) > 1;

  if (!wantsQuality && !wantsOtherAudio && containerOk && videoOk && audioOk)
    return { mode: 'direct' };
  if (wantsQuality && (!m.height || wantsQuality.height < m.height)) {
    return { mode: 'hls', video: 'transcode', height: wantsQuality.height };
  }
  // Same quality: repackage H.264 (fast), convert everything else.
  return {
    mode: 'hls',
    video: m.videoCodec === 'h264' ? 'copy' : 'transcode',
    height: m.height && m.height > 1080 ? 1080 : null,
  };
}
