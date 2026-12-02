import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { normalizeLang } from './filename';

const run = promisify(execFile);

export interface ProbeResult {
  container: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioTracks: {
    lang: string | null;
    label: string | null;
    codec: string | null;
    channels: number | null;
  }[];
  subtitles: { lang: string | null; label: string | null; ref: string }[];
}

let available: boolean | null = null;

/** ffprobe is optional: without it the scanner still works, just without technical details. */
export async function ffprobeAvailable(
  bin = process.env.FFPROBE_PATH ?? 'ffprobe',
): Promise<boolean> {
  if (available !== null) return available;
  try {
    await run(bin, ['-version'], { timeout: 5_000 });
    available = true;
  } catch {
    available = false;
  }
  return available;
}

export async function probe(
  file: string,
  bin = process.env.FFPROBE_PATH ?? 'ffprobe',
): Promise<ProbeResult | null> {
  if (!(await ffprobeAvailable(bin))) return null;
  try {
    const { stdout } = await run(
      bin,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
      {
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024,
      },
    );
    const data = JSON.parse(stdout) as {
      format?: { format_name?: string; duration?: string };
      streams?: {
        index: number;
        codec_type: string;
        codec_name?: string;
        width?: number;
        height?: number;
        channels?: number;
        tags?: Record<string, string>;
      }[];
    };
    const streams = data.streams ?? [];
    const video = streams.find(
      (s) => s.codec_type === 'video' && s.codec_name !== 'mjpeg' && s.codec_name !== 'png',
    );
    return {
      container: data.format?.format_name?.split(',')[0] ?? null,
      durationSec: data.format?.duration ? Math.round(Number(data.format.duration)) : null,
      width: video?.width ?? null,
      height: video?.height ?? null,
      videoCodec: video?.codec_name ?? null,
      audioTracks: streams
        .filter((s) => s.codec_type === 'audio')
        .map((s) => ({
          lang: normalizeLang(s.tags?.language),
          label: s.tags?.title ?? null,
          codec: s.codec_name ?? null,
          channels: s.channels ?? null,
        })),
      subtitles: streams
        .filter((s) => s.codec_type === 'subtitle')
        .map((s) => ({
          lang: normalizeLang(s.tags?.language),
          label: s.tags?.title ?? null,
          ref: `embedded:${s.index}`,
        })),
    };
  } catch {
    return null;
  }
}
