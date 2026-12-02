import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyBaseLogger } from 'fastify';
import { QUALITIES } from './compat';

interface Job {
  id: string;
  dir: string;
  proc: ChildProcess | null;
  done: boolean;
  failed: string | null;
  lastAccess: number;
}

export interface JobSpec {
  input: string;
  audioIndex: number;
  video: 'copy' | 'transcode';
  height: number | null;
}

const MAX_RUNNING = 2;
const IDLE_KILL_MS = 10 * 60 * 1000;
const KEEP_FINISHED_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_BYTES = 20 * 1024 ** 3;

/**
 * On-the-fly HLS: ffmpeg writes 6-second segments into a cache folder while the player
 * reads the growing playlist. Finished outputs are reused for a day; idle jobs are stopped.
 */
export class Transcoder {
  private jobs = new Map<string, Job>();
  private sweeper: NodeJS.Timeout;

  constructor(
    private cacheDir: string,
    private ffmpeg: string,
    private log: FastifyBaseLogger,
  ) {
    this.sweeper = setInterval(() => void this.sweep(), 60_000);
    this.sweeper.unref();
  }

  static jobId(spec: JobSpec) {
    return createHash('sha256')
      .update(JSON.stringify([spec.input, spec.audioIndex, spec.video, spec.height]))
      .digest('hex')
      .slice(0, 20);
  }

  get running() {
    return [...this.jobs.values()].filter((j) => j.proc && !j.done).length;
  }

  async start(spec: JobSpec): Promise<string> {
    const id = Transcoder.jobId(spec);
    const existing = this.jobs.get(id);
    if (existing && !existing.failed) {
      existing.lastAccess = Date.now();
      return id;
    }
    const dir = join(this.cacheDir, id);
    // A finished output from an earlier run (or before a restart) is reused as-is.
    const playlist = await readFile(join(dir, 'index.m3u8'), 'utf8').catch(() => '');
    if (playlist.includes('#EXT-X-ENDLIST')) {
      this.jobs.set(id, { id, dir, proc: null, done: true, failed: null, lastAccess: Date.now() });
      return id;
    }
    if (this.running >= MAX_RUNNING) this.stopOldest();
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const q = QUALITIES.find((x) => x.height === spec.height);
    const video =
      spec.video === 'copy'
        ? ['-c:v', 'copy']
        : [
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '21',
            '-pix_fmt',
            'yuv420p',
            '-profile:v',
            'high',
            '-g',
            '48',
            '-keyint_min',
            '48',
            '-sc_threshold',
            '0',
            ...(spec.height ? ['-vf', `scale=-2:'min(${spec.height},ih)'`] : []),
            ...(q
              ? [
                  '-maxrate',
                  q.bitrate,
                  '-bufsize',
                  String(parseInt(q.bitrate) * 2) + q.bitrate.replace(/\d+/, ''),
                ]
              : []),
          ];
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-i',
      spec.input,
      '-map',
      '0:v:0',
      '-map',
      `0:a:${spec.audioIndex}?`,
      ...video,
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '160k',
      '-f',
      'hls',
      '-hls_time',
      '6',
      '-hls_playlist_type',
      'event',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      join(dir, 'seg_%05d.ts'),
      join(dir, 'index.m3u8'),
    ];
    const proc = spawn(this.ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const job: Job = { id, dir, proc, done: false, failed: null, lastAccess: Date.now() };
    let stderr = '';
    proc.stderr?.on('data', (d) => (stderr = (stderr + String(d)).slice(-2000)));
    proc.on('exit', (code, signal) => {
      job.proc = null;
      if (code === 0) job.done = true;
      else if (signal !== 'SIGKILL' && signal !== 'SIGTERM') {
        job.failed = stderr.trim().split('\n').pop() || `ffmpeg exited with ${code}`;
        this.log.warn({ job: id, err: job.failed }, 'transcode failed');
      }
    });
    proc.on('error', (err) => {
      job.failed = err.message;
      job.proc = null;
    });
    this.jobs.set(id, job);
    this.log.info({ job: id, mode: spec.video, height: spec.height }, 'transcode started');
    return id;
  }

  /** Wait until the playlist has at least one segment (or the job failed). */
  async playlist(id: string, timeoutMs = 45_000): Promise<string | null> {
    const job = this.jobs.get(id);
    const dir = job?.dir ?? join(this.cacheDir, id);
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (job) job.lastAccess = Date.now();
      const text = await readFile(join(dir, 'index.m3u8'), 'utf8').catch(() => '');
      if (text.includes('#EXTINF')) return text;
      if (job?.failed) throw new Error(job.failed);
      if (!job) return null;
      await new Promise((r) => setTimeout(r, 300));
    }
    return null;
  }

  segmentPath(id: string, file: string): string | null {
    if (!/^seg_\d{5}\.ts$/.test(file) || !/^[a-f0-9]{20}$/.test(id)) return null;
    const job = this.jobs.get(id);
    if (job) job.lastAccess = Date.now();
    return join(job?.dir ?? join(this.cacheDir, id), file);
  }

  /** Cached subtitle conversions live next to the jobs. */
  subtitleCachePath(key: string) {
    return join(
      this.cacheDir,
      'subs',
      createHash('sha256').update(key).digest('hex').slice(0, 24) + '.vtt',
    );
  }

  private stopOldest() {
    const running = [...this.jobs.values()]
      .filter((j) => j.proc && !j.done)
      .sort((a, b) => a.lastAccess - b.lastAccess);
    running[0]?.proc?.kill('SIGKILL');
  }

  private async sweep() {
    const now = Date.now();
    for (const job of this.jobs.values()) {
      if (job.proc && !job.done && now - job.lastAccess > IDLE_KILL_MS) {
        job.proc.kill('SIGKILL');
        this.jobs.delete(job.id);
        await rm(job.dir, { recursive: true, force: true });
      } else if (!job.proc && now - job.lastAccess > KEEP_FINISHED_MS) {
        this.jobs.delete(job.id);
        await rm(job.dir, { recursive: true, force: true });
      }
    }
    // Size cap: drop the least recently used outputs.
    const dirs = await readdir(this.cacheDir, { withFileTypes: true }).catch(() => []);
    const sized: { dir: string; bytes: number; mtime: number }[] = [];
    for (const d of dirs) {
      if (!d.isDirectory() || d.name === 'subs') continue;
      const dir = join(this.cacheDir, d.name);
      const files = await readdir(dir).catch(() => []);
      let bytes = 0;
      let mtime = 0;
      for (const f of files) {
        const s = await stat(join(dir, f)).catch(() => null);
        if (s) {
          bytes += s.size;
          mtime = Math.max(mtime, s.mtimeMs);
        }
      }
      sized.push({ dir, bytes, mtime });
    }
    let total = sized.reduce((a, b) => a + b.bytes, 0);
    for (const s of sized.sort((a, b) => a.mtime - b.mtime)) {
      if (total <= MAX_CACHE_BYTES) break;
      const id = s.dir.split('/').pop()!;
      if (this.jobs.get(id)?.proc) continue;
      await rm(s.dir, { recursive: true, force: true });
      this.jobs.delete(id);
      total -= s.bytes;
    }
  }

  async close() {
    clearInterval(this.sweeper);
    for (const j of this.jobs.values()) j.proc?.kill('SIGKILL');
  }
}
