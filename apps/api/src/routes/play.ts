import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireProfile } from '../auth/session';
import { titleAccessFilter } from '../db/access';
import { Profile, Title, WatchProgress, WatchStat } from '../db/models';
import { qualityLabel } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import { planPlayback, QUALITIES } from '../stream/compat';
import { resolveInRoot } from '../stream/paths';
import type { Transcoder } from '../stream/transcoder';
import { hlsUrl, localFileUrl, subtitleUrl } from '../stream/urls';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

const LANG: Record<string, string> = {
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  bn: 'Bengali',
  pa: 'Punjabi',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  zh: 'Chinese',
  de: 'German',
};
const langLabel = (l: string | null | undefined, fallback: string) =>
  l ? (LANG[l] ?? l.toUpperCase()) : fallback;

function episodeList(t: Doc) {
  return (t.seasons ?? [])
    .flatMap((s: Doc) => (s.episodes ?? []).map((e: Doc) => ({ season: s.number as number, ...e })))
    .filter((e: Doc) => e.media)
    .sort((a: Doc, b: Doc) => a.season - b.season || a.number - b.number);
}

export async function playRoutes(
  app: FastifyInstance,
  { providers, transcoder }: { providers: Providers; transcoder: Transcoder },
) {
  /**
- Everything the player needs: the stream URL (direct or HLS), qualities, audio tracks,
- subtitles, intro/credits markers, resume position and the next episode.
   */
  app.get('/v1/play/:slug', async (req) => {
    const auth = requireProfile(req);
    const { slug } = req.params as { slug: string };
    const q = parse(
      req,
      z.object({
        s: z.coerce.number().int().min(0).optional(),
        e: z.coerce.number().int().min(1).optional(),
        quality: z
          .enum(['auto', 'orig', ...QUALITIES.map((x) => x.id)] as [string, ...string[]])
          .default('auto'),
        audio: z.coerce.number().int().min(0).max(20).default(0),
      }),
      req.query,
    );
    const t = (await Title.findOne({
      slug,
      ...titleAccessFilter(auth.viewer),
    }).lean()) as Doc | null;
    if (!t) throw app.httpErrors.notFound('Title not found');

    // Which episode? Explicit, else where you left off, else the first.
    const episodes = t.kind === 'SERIES' ? episodeList(t) : [];
    let episode: Doc | null = null;
    if (t.kind === 'SERIES') {
      if (q.s !== undefined && q.e)
        episode = episodes.find((e: Doc) => e.season === q.s && e.number === q.e) ?? null;
      if (!episode) {
        const last = await WatchProgress.findOne({ profileId: auth.profile.id, titleId: t._id })
          .sort({ updatedAt: -1 })
          .lean();
        const idx = last
          ? episodes.findIndex((e: Doc) => e.season === last.season && e.number === last.episode)
          : -1;
        episode =
          idx >= 0
            ? last!.completed
              ? (episodes[idx + 1] ?? episodes[idx])
              : episodes[idx]
            : (episodes[0] ?? null);
      }
      if (!episode) throw app.httpErrors.notFound('No playable episodes');
    }
    const media: Doc | null = episode ? episode.media : t.media;
    const tmdbId =
      t.kind === 'MOVIE' && Number.isSafeInteger(t.externalIds?.tmdb) && t.externalIds.tmdb > 0
        ? t.externalIds.tmdb
        : null;

    // Stream source.
    let source: { mode: 'direct' | 'hls' | 'embed'; url: string };
    let qualities: { id: string; label: string }[] = [];

    if (tmdbId !== null) {
      source = {
        mode: 'embed',
        url: `https://zoryva.me/embed/movie/${tmdbId}?color=%23ff0a43`,
      };
    } else if (!media) {
      throw app.httpErrors.notFound('This title has no video file');
    } else if (media.provider === 'internet-archive') {
      const s = await providers.archive.getStreamSource(media.ref);
      source = { mode: 'direct', url: s.url };
    } else if (media.provider === 'local-library') {
      const root = providers.library?.root;
      const file = root ? await resolveInRoot(root, media.ref) : null;
      if (!file) throw app.httpErrors.notFound('The video file is missing from the media folder');
      const plan = planPlayback(media as never, {
        quality: ['auto', 'orig'].includes(q.quality) ? undefined : q.quality,
        audio: q.audio,
      });
      if (plan.mode === 'direct') source = { mode: 'direct', url: localFileUrl(media.ref) };
      else {import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { requireProfile } from '../auth/session';
import { titleAccessFilter } from '../db/access';
import { Profile, Title, WatchProgress, WatchStat } from '../db/models';
import { qualityLabel } from '../lib/title-view';
import { parse } from '../lib/validate';
import type { Providers } from '../providers';
import { planPlayback, QUALITIES } from '../stream/compat';
import { resolveInRoot } from '../stream/paths';
import type { Transcoder } from '../stream/transcoder';
import { hlsUrl, localFileUrl, subtitleUrl } from '../stream/urls';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

const LANG: Record<string, string> = {
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  bn: 'Bengali',
  pa: 'Punjabi',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  zh: 'Chinese',
  de: 'German',
};
const langLabel = (l: string | null | undefined, fallback: string) =>
  l ? (LANG[l] ?? l.toUpperCase()) : fallback;

function episodeList(t: Doc) {
  return (t.seasons ?? [])
    .flatMap((s: Doc) => (s.episodes ?? []).map((e: Doc) => ({ season: s.number as number, ...e })))
    .filter((e: Doc) => e.media)
    .sort((a: Doc, b: Doc) => a.season - b.season || a.number - b.number);
}

export async function playRoutes(
  app: FastifyInstance,
  { providers, transcoder }: { providers: Providers; transcoder: Transcoder },
) {
  /**
   * Everything the player needs: the stream URL (direct or HLS), qualities, audio tracks,
   * subtitles, intro/credits markers, resume position and the next episode.
   */
  app.get('/v1/play/:slug', async (req) => {
    const auth = requireProfile(req);
    const { slug } = req.params as { slug: string };
    const q = parse(
      req,
      z.object({
        s: z.coerce.number().int().min(0).optional(),
        e: z.coerce.number().int().min(1).optional(),
        quality: z
          .enum(['auto', 'orig', ...QUALITIES.map((x) => x.id)] as [string, ...string[]])
          .default('auto'),
        audio: z.coerce.number().int().min(0).max(20).default(0),
      }),
      req.query,
    );
    const t = (await Title.findOne({
      slug,
      ...titleAccessFilter(auth.viewer),
    }).lean()) as Doc | null;
    if (!t) throw app.httpErrors.notFound('Title not found');

    // Which episode? Explicit, else where you left off, else the first.
    const episodes = t.kind === 'SERIES' ? episodeList(t) : [];
    let episode: Doc | null = null;
    if (t.kind === 'SERIES') {
      if (q.s !== undefined && q.e)
        episode = episodes.find((e: Doc) => e.season === q.s && e.number === q.e) ?? null;
      if (!episode) {
        const last = await WatchProgress.findOne({ profileId: auth.profile.id, titleId: t._id })
          .sort({ updatedAt: -1 })
          .lean();
        const idx = last
          ? episodes.findIndex((e: Doc) => e.season === last.season && e.number === last.episode)
          : -1;
        episode =
          idx >= 0
            ? last!.completed
              ? (episodes[idx + 1] ?? episodes[idx])
              : episodes[idx]
            : (episodes[0] ?? null);
      }
      if (!episode) throw app.httpErrors.notFound('No playable episodes');
    }
    const media: Doc | null = episode ? episode.media : t.media;
    const tmdbId =
      t.kind === 'MOVIE' && Number.isSafeInteger(t.externalIds?.tmdb) && t.externalIds.tmdb > 0
        ? t.externalIds.tmdb
        : null;

    // Stream source.
    let source: { mode: 'direct' | 'hls' | 'embed'; url: string };
    let qualities: { id: string; label: string }[] = [];
    const peachifyAvailable = providers.registry
      .streamProviders()
      .some((provider) => provider.info.id === providers.peachify.info.id);
    if (peachifyAvailable && tmdbId !== null) {
      source = { mode: 'embed', url: providers.peachify.embedUrl(tmdbId) };
    } else if (!media) {
      throw app.httpErrors.notFound('This title has no video file');
    } else if (media.provider === 'internet-archive') {
      const s = await providers.archive.getStreamSource(media.ref);
      source = { mode: 'direct', url: s.url };
    } else if (media.provider === 'local-library') {
      const root = providers.library?.root;
      const file = root ? await resolveInRoot(root, media.ref) : null;
      if (!file) throw app.httpErrors.notFound('The video file is missing from the media folder');
      const plan = planPlayback(media as never, {
        quality: ['auto', 'orig'].includes(q.quality) ? undefined : q.quality,
        audio: q.audio,
      });
      if (plan.mode === 'direct') source = { mode: 'direct', url: localFileUrl(media.ref) };
      else {
        const job = await transcoder.start({
          input: file,
          audioIndex: q.audio,
          video: plan.video,
          height: plan.height,
        });
        source = { mode: 'hls', url: hlsUrl(job) };
      }
      qualities = [
        { id: 'orig', label: `Original${media.height ? ` (${qualityLabel(media.height)})` : ''}` },
        ...QUALITIES.filter((x) => !media.height || x.height < media.height).map((x) => ({
          id: x.id,
          label: `${x.id}p (saves data)`,
        })),
      ];
    } else {
      throw app.httpErrors.notFound('Unsupported source');
    }

    const subtitles =
      source.mode !== 'embed' && media?.provider === 'local-library'
        ? (media.subtitles ?? []).map((s: Doc, i: number) => ({
            id: String(i),
            lang: s.lang ?? 'und',
            label: s.label || langLabel(s.lang, `Subtitle ${i + 1}`),
            url: subtitleUrl(media.ref, s.ref),
          }))
        : [];
    const audioTracks = (media?.audioTracks ?? []).map((a: Doc, i: number) => ({
      index: i,
      lang: a.lang ?? null,
      label: a.label || langLabel(a.lang, `Track ${i + 1}`),
    }));

    // Resume point.
    const progress = await WatchProgress.findOne({
      profileId: auth.profile.id,
      titleId: t._id,
      season: episode?.season ?? null,
      episode: episode?.number ?? null,
    }).lean();
    const startAt =
      progress && !progress.completed && progress.positionSec > 10 ? progress.positionSec : 0;

    const idx = episode
      ? episodes.findIndex((e: Doc) => e.season === episode!.season && e.number === episode!.number)
      : -1;
    const next = idx >= 0 ? episodes[idx + 1] : null;
    const profile = await Profile.findById(auth.profile.id, { preferences: 1 }).lean();

    return {
      title: {
        id: String(t._id),
        slug: t.slug,
        name: t.name,
        kind: t.kind,
        maturity: t.maturity,
        backdrop: t.images?.backdrop ?? null,
        logo: t.images?.logo ?? null,
      },
      episode: episode
        ? { season: episode.season, number: episode.number, name: episode.name }
        : null,
      next: next
        ? {
            season: next.season,
            number: next.number,
            name: next.name,
            stillUrl: next.stillUrl ?? null,
          }
        : null,
      source,
      durationSec:
        source.mode === 'embed'
          ? 0
          : media?.durationSec ?? (episode?.runtimeMinutes ?? t.runtimeMinutes ?? 0) * 60,
      quality: q.quality,
      qualities,
      audio: q.audio,
      audioTracks,
      subtitles,
      preferredSubtitle: profile?.preferences?.subtitleLang ?? null,
      autoplayNext: profile?.preferences?.autoplayNext !== false,
      markers: {
        introStart: episode?.introStart ?? null,
        introEnd: episode?.introEnd ?? null,
        recapEnd: episode?.recapEnd ?? null,
        creditsStart: episode?.creditsStart ?? null,
      },
      startAt,
    };
  });

  /** Saved every ~10 s while playing; also records watch time for the admin stats. */
  app.put(
    '/v1/progress',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req) => {
      const auth = requireProfile(req);
      const body = parse(
        req,
        z.object({
          titleId: z.string().refine((v) => Types.ObjectId.isValid(v)),
          season: z.number().int().min(0).nullable().default(null),
          episode: z.number().int().min(1).nullable().default(null),
          positionSec: z
            .number()
            .min(0)
            .max(24 * 3600),
          durationSec: z
            .number()
            .min(1)
            .max(24 * 3600),
          creditsStart: z.number().nullable().optional(),
        }),
        req.body,
      );
      const t = await Title.findOne(
        { _id: body.titleId, ...titleAccessFilter(auth.viewer) },
        { maturity: 1 },
      ).lean();
      if (!t) throw app.httpErrors.notFound();
      const profile = await Profile.findById(auth.profile.id, { adultKeepHistory: 1 }).lean();
      // 18+ viewing leaves no trace unless the profile opted in.
      if (t.maturity === 'ADULT_18_PLUS' && !profile?.adultKeepHistory) return { saved: false };

      const remaining = body.durationSec - body.positionSec;
      // Finished: past the credits marker, or nearly at the end (5% of the length, at most 90 s).
      const completed =
        (body.creditsStart ? body.positionSec >= body.creditsStart : false) ||
        remaining <= Math.min(90, body.durationSec * 0.05);
      const key = {
        profileId: auth.profile.id,
        titleId: t._id,
        season: body.season,
        episode: body.episode,
      };
      const prev = await WatchProgress.findOneAndUpdate(
        key,
        {
          $set: {
            positionSec: body.positionSec,
            durationSec: body.durationSec,
            completed,
            maturity: t.maturity,
          },
        },
        { upsert: true, returnDocument: 'before' },
      ).lean();

      // Watch time: forward progress since the last beat, capped so seeking doesn't count.
      const delta = Math.max(
        0,
        Math.min(30, body.positionSec - (prev?.positionSec ?? body.positionSec)),
      );
      if (delta > 0) {
        const day = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
        await WatchStat.updateOne(
          { day, profileId: auth.profile.id, titleId: t._id },
          { $inc: { seconds: delta }, $setOnInsert: { userId: auth.user.id } },
          { upsert: true },
        );
      }
      return { saved: true, completed };
    },
  );

  /** Progress for a title (episode bars on the title page). */
  app.get('/v1/progress/:titleId', async (req) => {
    const auth = requireProfile(req);
    const { titleId } = req.params as { titleId: string };
    if (!Types.ObjectId.isValid(titleId)) throw app.httpErrors.notFound();
    const rows = await WatchProgress.find({ profileId: auth.profile.id, titleId })
      .sort({ updatedAt: -1 })
      .lean();
    return {
      latest: rows[0]
        ? {
            season: rows[0].season,
            episode: rows[0].episode,
            positionSec: rows[0].positionSec,
            durationSec: rows[0].durationSec,
            completed: rows[0].completed,
          }
        : null,
      episodes: Object.fromEntries(
        rows.map((r) => [
          `${r.season ?? 0}:${r.episode ?? 0}`,
          { positionSec: r.positionSec, durationSec: r.durationSec, completed: r.completed },
        ]),
      ),
    };
  });

  /** "Remove from Continue Watching". */
  app.delete('/v1/progress/:titleId', async (req) => {
    const auth = requireProfile(req);
    const { titleId } = req.params as { titleId: string };
    if (Types.ObjectId.isValid(titleId))
      await WatchProgress.deleteMany({ profileId: auth.profile.id, titleId });
    return { ok: true };
  });
}

        const job = await transcoder.start({
          input: file,
          audioIndex: q.audio,
          video: plan.video,
          height: plan.height,
        });
        source = { mode: 'hls', url: hlsUrl(job) };
      }
      qualities = [
        { id: 'orig', label: `Original${media.height ? ` (${qualityLabel(media.height)})` : ''}` },
        ...QUALITIES.filter((x) => !media.height || x.height < media.height).map((x) => ({
          id: x.id,
          label: `${x.id}p (saves data)`,
        })),
      ];
    } else {
      throw app.httpErrors.notFound('Unsupported source');
    }

    const subtitles =
      source.mode !== 'embed' && media?.provider === 'local-library'
        ? (media.subtitles ?? []).map((s: Doc, i: number) => ({
            id: String(i),
            lang: s.lang ?? 'und',
            label: s.label || langLabel(s.lang, `Subtitle ${i + 1}`),
            url: subtitleUrl(media.ref, s.ref),
          }))
        : [];
    const audioTracks = (media?.audioTracks ?? []).map((a: Doc, i: number) => ({
      index: i,
      lang: a.lang ?? null,
      label: a.label || langLabel(a.lang, `Track ${i + 1}`),
    }));

    // Resume point.
    const progress = await WatchProgress.findOne({
      profileId: auth.profile.id,
      titleId: t._id,
      season: episode?.season ?? null,
      episode: episode?.number ?? null,
    }).lean();
    const startAt =
      progress && !progress.completed && progress.positionSec > 10 ? progress.positionSec : 0;

    const idx = episode
      ? episodes.findIndex((e: Doc) => e.season === episode!.season && e.number === episode!.number)
      : -1;
    const next = idx >= 0 ? episodes[idx + 1] : null;
    const profile = await Profile.findById(auth.profile.id, { preferences: 1 }).lean();

    return {
      title: {
        id: String(t._id),
        slug: t.slug,
        name: t.name,
        kind: t.kind,
        maturity: t.maturity,
        backdrop: t.images?.backdrop ?? null,
        logo: t.images?.logo ?? null,
      },
      episode: episode
        ? { season: episode.season, number: episode.number, name: episode.name }
        : null,
      next: next
        ? {
            season: next.season,
            number: next.number,
            name: next.name,
            stillUrl: next.stillUrl ?? null,
          }
        : null,
      source,
      durationSec:
        source.mode === 'embed'
          ? 0
          : media?.durationSec ?? (episode?.runtimeMinutes ?? t.runtimeMinutes ?? 0) * 60,
      quality: q.quality,
      qualities,
      audio: q.audio,
      audioTracks,
      subtitles,
      preferredSubtitle: profile?.preferences?.subtitleLang ?? null,
      autoplayNext: profile?.preferences?.autoplayNext !== false,
      markers: {
        introStart: episode?.introStart ?? null,
        introEnd: episode?.introEnd ?? null,
        recapEnd: episode?.recapEnd ?? null,
        creditsStart: episode?.creditsStart ?? null,
      },
      startAt,
    };
  });

  /** Saved every ~10 s while playing; also records watch time for the admin stats. */
  app.put(
    '/v1/progress',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req) => {
      const auth = requireProfile(req);
      const body = parse(
        req,
        z.object({
          titleId: z.string().refine((v) => Types.ObjectId.isValid(v)),
          season: z.number().int().min(0).nullable().default(null),
          episode: z.number().int().min(1).nullable().default(null),
          positionSec: z
            .number()
            .min(0)
            .max(24 * 3600),
          durationSec: z
            .number()
            .min(1)
            .max(24 * 3600),
          creditsStart: z.number().nullable().optional(),
        }),
        req.body,
      );
      const t = await Title.findOne(
        { _id: body.titleId, ...titleAccessFilter(auth.viewer) },
        { maturity: 1 },
      ).lean();
      if (!t) throw app.httpErrors.notFound();
      const profile = await Profile.findById(auth.profile.id, { adultKeepHistory: 1 }).lean();
      // 18+ viewing leaves no trace unless the profile opted in.
      if (t.maturity === 'ADULT_18_PLUS' && !profile?.adultKeepHistory) return { saved: false };

      const remaining = body.durationSec - body.positionSec;
      // Finished: past the credits marker, or nearly at the end (5% of the length, at most 90 s).
      const completed =
        (body.creditsStart ? body.positionSec >= body.creditsStart : false) ||
        remaining <= Math.min(90, body.durationSec * 0.05);
      const key = {
        profileId: auth.profile.id,
        titleId: t._id,
        season: body.season,
        episode: body.episode,
      };
      const prev = await WatchProgress.findOneAndUpdate(
        key,
        {
          $set: {
            positionSec: body.positionSec,
            durationSec: body.durationSec,
            completed,
            maturity: t.maturity,
          },
        },
        { upsert: true, returnDocument: 'before' },
      ).lean();

      // Watch time: forward progress since the last beat, capped so seeking doesn't count.
      const delta = Math.max(
        0,
        Math.min(30, body.positionSec - (prev?.positionSec ?? body.positionSec)),
      );
      if (delta > 0) {
        const day = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
        await WatchStat.updateOne(
          { day, profileId: auth.profile.id, titleId: t._id },
          { $inc: { seconds: delta }, $setOnInsert: { userId: auth.user.id } },
          { upsert: true },
        );
      }
      return { saved: true, completed };
    },
  );

  /** Progress for a title (episode bars on the title page). */
  app.get('/v1/progress/:titleId', async (req) => {
    const auth = requireProfile(req);
    const { titleId } = req.params as { titleId: string };
    if (!Types.ObjectId.isValid(titleId)) throw app.httpErrors.notFound();
    const rows = await WatchProgress.find({ profileId: auth.profile.id, titleId })
      .sort({ updatedAt: -1 })
      .lean();
    return {
      latest: rows[0]
        ? {
            season: rows[0].season,
            episode: rows[0].episode,
            positionSec: rows[0].positionSec,
            durationSec: rows[0].durationSec,
            completed: rows[0].completed,
          }
        : null,
      episodes: Object.fromEntries(
        rows.map((r) => [
          `${r.season ?? 0}:${r.episode ?? 0}`,
          { positionSec: r.positionSec, durationSec: r.durationSec, completed: r.completed },
        ]),
      ),
    };
  });

  /** "Remove from Continue Watching". */
  app.delete('/v1/progress/:titleId', async (req) => {
    const auth = requireProfile(req);
    const { titleId } = req.params as { titleId: string };
    if (Types.ObjectId.isValid(titleId))
      await WatchProgress.deleteMany({ profileId: auth.profile.id, titleId });
    return { ok: true };
  });
}