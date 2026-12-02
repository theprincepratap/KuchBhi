import type { FastifyInstance } from 'fastify';
import { requireAuth, requireProfile } from '../auth/session';
import { http } from '../lib/http';
import type { Providers } from '../providers';
import type { SportEvent } from '../providers/sports';
import { SPORTS } from '../providers/thesportsdb';
import { checkSigned, sign } from '../stream/urls';

const PROXY_TTL_MS = 6 * 60 * 60 * 1000;

function proxyUrl(u: string) {
  const exp = Date.now() + PROXY_TTL_MS;
  return `/api/v1/stream/proxy?${new URLSearchParams({ u, exp: String(exp), sig: sign(`proxy:${u}`, exp) })}`;
}

/** Never proxy to this machine or the home network. */
function isPrivateHost(u: string) {
  try {
    const h = new URL(u).hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h.endsWith('.local') ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      /^169\.254\./.test(h) ||
      h === '0.0.0.0' ||
      h.startsWith('[')
    );
  } catch {
    return true;
  }
}

export async function liveRoutes(app: FastifyInstance, { providers }: { providers: Providers }) {
  const eventsFor = async (sport: string): Promise<SportEvent[]> => {
    const lists: SportEvent[][] = [];
    if (sport === 'cricket' && providers.cricket)
      lists.push(await providers.cricket.current().catch(() => []));
    lists.push(await providers.sportsdb.events(sport).catch(() => []));
    // Prefer CricketData's live scores when both list the same match.
    const seen = new Set<string>();
    return lists.flat().filter((e) => {
      const key = `${e.home.name}|${e.away.name}|${(e.startsAt ?? '').slice(0, 10)}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  app.get('/v1/sports', async (req) => {
    requireAuth(req);
    return {
      sports: Object.entries(SPORTS).map(([id, s]) => ({ id, label: s.label })),
      cricketScores: Boolean(providers.cricket),
    };
  });

  app.get('/v1/sports/:sport/events', async (req) => {
    requireProfile(req);
    const { sport } = req.params as { sport: string };
    if (!SPORTS[sport]) throw app.httpErrors.notFound('Unknown sport');
    const events = await eventsFor(sport);
    const by = (s: SportEvent['status']) => events.filter((e) => e.status === s);
    const t = (e: SportEvent) => Date.parse(e.startsAt ?? '') || 0;
    return {
      sport,
      label: SPORTS[sport]!.label,
      live: by('LIVE').sort((a, b) => t(a) - t(b)),
      upcoming: by('SCHEDULED')
        .sort((a, b) => t(a) - t(b))
        .slice(0, 30),
      results: by('COMPLETED')
        .sort((a, b) => t(b) - t(a))
        .slice(0, 30),
      cricketScores: sport === 'cricket' ? Boolean(providers.cricket) : null,
      updatedAt: new Date().toISOString(),
    };
  });

  app.get('/v1/sports/events/:id', async (req) => {
    requireProfile(req);
    const { id } = req.params as { id: string };
    const [provider, raw] = id.split(':');
    let event: SportEvent | undefined;
    for (const sport of Object.keys(SPORTS)) {
      event = (await eventsFor(sport)).find((e) => e.id === id);
      if (event) break;
    }
    if (!event) throw app.httpErrors.notFound('Match not found');
    const scorecard =
      provider === 'cricketdata' && providers.cricket && raw
        ? await providers.cricket.scorecard(raw).catch(() => null)
        : null;
    return { event, scorecard };
  });

  // ---- Live TV -------------------------------------------------------------------------

  app.get('/v1/live-tv', async (req) => {
    const auth = requireProfile(req);
    if (auth.viewer.isKids || !providers.liveTv)
      return { configured: Boolean(providers.liveTv), groups: [] };
    const channels = await providers.liveTv.channels().catch(() => []);
    const groups = new Map<string, typeof channels>();
    for (const c of channels) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
    return {
      configured: true,
      groups: [...groups.entries()].map(([name, list]) => ({
        name,
        channels: list.map(({ url: _url, ...c }) => c),
      })),
    };
  });

  /** Player info for a channel (same shape as /v1/play, marked live). */
  app.get('/v1/live-tv/:id/play', async (req) => {
    const auth = requireProfile(req);
    if (auth.viewer.isKids || !providers.liveTv) throw app.httpErrors.notFound();
    const { id } = req.params as { id: string };
    const ch = (await providers.liveTv.channels()).find((c) => c.id === id);
    if (!ch) throw app.httpErrors.notFound('Channel not found');
    return {
      live: true,
      title: {
        id: '',
        slug: `live/${ch.id}`,
        name: ch.name,
        kind: 'LIVE',
        maturity: 'TEEN',
        backdrop: null,
        logo: ch.logo,
      },
      episode: null,
      next: null,
      source: { mode: 'hls', url: proxyUrl(ch.url) },
      durationSec: 0,
      quality: 'auto',
      qualities: [],
      audio: 0,
      audioTracks: [],
      subtitles: [],
      preferredSubtitle: null,
      autoplayNext: false,
      markers: { introStart: null, introEnd: null, recapEnd: null, creditsStart: null },
      startAt: 0,
    };
  });

  /**
   * Signed pass-through for live streams (most IPTV servers don't allow browser CORS).
   * Playlists are rewritten so every segment / sub-playlist / key also goes through here.
   */
  app.get('/v1/stream/proxy', { config: { rateLimit: false } }, async (req, reply) => {
    const q = req.query as { u?: string; exp?: string; sig?: string };
    if (!q.u || !checkSigned(`proxy:${q.u}`, q))
      return reply.code(403).send({ message: 'Link expired' });
    if (!/^https?:\/\//i.test(q.u) || isPrivateHost(q.u))
      return reply.code(400).send({ message: 'Not allowed' });
    const upstream = await http(q.u, { timeoutMs: 15_000, retries: 1 }).catch(() => null);
    if (!upstream || !upstream.ok) return reply.code(502).send({ message: 'Channel is offline' });
    const type = upstream.headers.get('content-type') ?? '';
    const isPlaylist = /mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(q.u);
    if (isPlaylist) {
      const base = upstream.url || q.u;
      const text = await upstream.text();
      const abs = (u: string) => new URL(u, base).toString();
      const out = text
        .split('\n')
        .map((line) => {
          const l = line.trim();
          if (!l) return line;
          if (l.startsWith('#'))
            return line.replace(/URI="([^"]+)"/g, (_m, u: string) => `URI="${proxyUrl(abs(u))}"`);
          return proxyUrl(abs(l));
        })
        .join('\n');
      return reply
        .header('content-type', 'application/vnd.apple.mpegurl')
        .header('cache-control', 'no-cache')
        .send(out);
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    return reply
      .header('content-type', type || 'video/mp2t')
      .header('cache-control', 'private, max-age=30')
      .send(body);
  });
}
