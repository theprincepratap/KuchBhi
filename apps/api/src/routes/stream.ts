import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import { Title } from '../db/models';
import type { Providers } from '../providers';
import { checkSigned, hlsSegmentQuery } from '../stream/urls';
import { contentTypeFor, resolveInRoot } from '../stream/paths';
import { subtitleAsVtt } from '../stream/subtitles';
import type { Transcoder } from '../stream/transcoder';

/**
 * Media bytes. These routes check the URL signature instead of a session, so Chromecast
 * and <video> range requests work. Signatures are created only by /v1/play after the
 * viewer's access check.
 */
export async function streamRoutes(
  app: FastifyInstance,
  {
    providers,
    transcoder,
    ffmpeg,
  }: { providers: Providers; transcoder: Transcoder; ffmpeg: string },
) {
  const noLimit = { config: { rateLimit: false } };

  app.get('/v1/stream/local', noLimit, async (req, reply) => {
    const q = req.query as { ref?: string; exp?: string; sig?: string };
    if (!q.ref || !checkSigned(`local:${q.ref}`, q))
      return reply.code(403).send({ message: 'Link expired' });
    const root = providers.library?.root;
    const file = root ? await resolveInRoot(root, q.ref) : null;
    if (!file) return reply.code(404).send({ message: 'File not found' });
    const st = await stat(file);
    const size = st.size;
    reply
      .header('accept-ranges', 'bytes')
      .header('content-type', contentTypeFor(file))
      .header('cache-control', 'private, max-age=3600');
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    if (range) {
      let start = range[1] ? Number(range[1]) : NaN;
      let end = range[2] ? Number(range[2]) : size - 1;
      if (Number.isNaN(start)) {
        start = Math.max(0, size - end); // "bytes=-500": last 500 bytes
        end = size - 1;
      }
      end = Math.min(end, size - 1);
      if (start > end || start >= size)
        return reply.code(416).header('content-range', `bytes */${size}`).send();
      reply
        .code(206)
        .header('content-range', `bytes ${start}-${end}/${size}`)
        .header('content-length', end - start + 1);
      return reply.send(createReadStream(file, { start, end }));
    }
    reply.header('content-length', size);
    return reply.send(createReadStream(file));
  });

  app.get('/v1/stream/hls/:job/:file', noLimit, async (req, reply) => {
    const { job, file } = req.params as { job: string; file: string };
    const q = req.query as { exp?: string; sig?: string };
    if (!checkSigned(`hls:${job}`, q)) return reply.code(403).send({ message: 'Link expired' });
    if (file === 'index.m3u8') {
      let text: string | null;
      try {
        text = await transcoder.playlist(job);
      } catch (err) {
        return reply
          .code(500)
          .send({ message: `Could not convert this video: ${(err as Error).message}` });
      }
      if (!text) return reply.code(404).send({ message: 'Stream not ready' });
      const query = hlsSegmentQuery(job, q.exp!, q.sig!);
      const signed = text
        .split('\n')
        .map((line) => (line && !line.startsWith('#') ? `${line}?${query}` : line))
        .join('\n');
      return reply
        .header('content-type', 'application/vnd.apple.mpegurl')
        .header('cache-control', 'no-cache')
        .send(signed);
    }
    const path = transcoder.segmentPath(job, file);
    if (!path) return reply.code(404).send();
    const data = await readFile(path).catch(() => null);
    if (!data) return reply.code(404).send();
    return reply
      .header('content-type', 'video/mp2t')
      .header('cache-control', 'private, max-age=86400')
      .send(data);
  });

  app.get('/v1/stream/subtitle', noLimit, async (req, reply) => {
    const q = req.query as { ref?: string; track?: string; exp?: string; sig?: string };
    if (!q.ref || !q.track || !checkSigned(`sub:${q.ref}#${q.track}`, q))
      return reply.code(403).send({ message: 'Link expired' });
    const root = providers.library?.root;
    const video = root ? await resolveInRoot(root, q.ref) : null;
    if (!video) return reply.code(404).send();
    const embedded = q.track.match(/^embedded:(\d+)$/);
    const sidecar = embedded ? null : root ? await resolveInRoot(root, q.track) : null;
    if (!embedded && !sidecar) return reply.code(404).send();
    // The track must belong to this title (no reading arbitrary files with a valid video link).
    const known = await Title.exists({
      $or: [
        { 'media.subtitles.ref': q.track },
        { 'seasons.episodes.media.subtitles.ref': q.track },
      ],
    });
    if (!known) return reply.code(404).send();
    try {
      const vtt = await subtitleAsVtt({
        videoPath: video,
        sidecarPath: sidecar,
        streamIndex: embedded ? Number(embedded[1]) : null,
        cachePath: transcoder.subtitleCachePath(`${q.ref}#${q.track}`),
        ffmpeg,
      });
      return reply
        .header('content-type', 'text/vtt; charset=utf-8')
        .header('cache-control', 'private, max-age=86400')
        .send(vtt);
    } catch (err) {
      req.log.warn({ err: (err as Error).message }, 'subtitle conversion failed');
      return reply.code(422).send({ message: 'This subtitle format is not supported' });
    }
  });
}
