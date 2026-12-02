import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** SRT → WebVTT (browsers only render WebVTT). */
export function srtToVtt(srt: string): string {
  const clean = srt.charCodeAt(0) === 0xfeff ? srt.slice(1) : srt; // byte-order mark
  const body = clean
    .replace(/\r+/g, '')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

/**
 * Get a subtitle as WebVTT: sidecar .vtt as-is, .srt converted in JS, .ass/.ssa and
 * embedded text tracks extracted with ffmpeg. Results are cached on disk.
 */
export async function subtitleAsVtt(opts: {
  videoPath: string;
  sidecarPath: string | null;
  streamIndex: number | null;
  cachePath: string;
  ffmpeg: string;
}): Promise<string> {
  const cached = await readFile(opts.cachePath, 'utf8').catch(() => null);
  if (cached) return cached;
  let vtt: string;
  if (opts.sidecarPath?.toLowerCase().endsWith('.vtt'))
    vtt = await readFile(opts.sidecarPath, 'utf8');
  else if (opts.sidecarPath?.toLowerCase().endsWith('.srt'))
    vtt = srtToVtt(await readFile(opts.sidecarPath, 'latin1').then((s) => decodeUtf8IfValid(s)));
  else {
    const input = opts.sidecarPath ?? opts.videoPath;
    const map = opts.sidecarPath ? '0:s:0' : `0:${opts.streamIndex}`;
    const { stdout } = await run(
      opts.ffmpeg,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-i',
        input,
        '-map',
        map,
        '-f',
        'webvtt',
        'pipe:1',
      ],
      {
        timeout: 120_000,
        maxBuffer: 20 * 1024 * 1024,
      },
    );
    vtt = stdout;
  }
  await mkdir(dirname(opts.cachePath), { recursive: true });
  await writeFile(opts.cachePath, vtt);
  return vtt;
}

/** Most .srt files are UTF-8; read as latin1 then re-decode so both encodings work. */
function decodeUtf8IfValid(latin1: string): string {
  const bytes = Buffer.from(latin1, 'latin1');
  const utf8 = bytes.toString('utf8');
  return utf8.includes('�') ? latin1 : utf8;
}
