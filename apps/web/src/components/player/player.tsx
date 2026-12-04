'use client';

import { cn } from '@kuchbhi/ui';
import type Hls from 'hls.js';
import {
  ArrowLeft,
  Captions,
  Cast,
  Check,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api-client';
import type { PlayInfo } from './types';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SAVE_EVERY_MS = 10_000;
const NEXT_COUNTDOWN = 10;

function fmt(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

type Menu = 'settings' | 'subtitles' | null;

export function Player({ initial }: { initial: PlayInfo }) {
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeAt = useRef<number>(initial.startAt);
  const lastTap = useRef<{ t: number; x: number } | null>(null);

  const [info, setInfo] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(initial.startAt);
  const [duration, setDuration] = useState(initial.durationSec);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [subtitle, setSubtitle] = useState<string | null>(() => {
    const pref = initial.preferredSubtitle;
    return pref ? (initial.subtitles.find((s) => s.lang === pref)?.id ?? null) : null;
  });
  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState<Menu>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextDismissed, setNextDismissed] = useState(false);
  const [toast, setToast] = useState<string | null>(
    initial.startAt > 0 ? `Resumed at ${fmt(initial.startAt)}` : null,
  );
  const [castable, setCastable] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const t = info.title;
  const heading = info.episode ? `${t.name}` : t.name;
  const sub = info.episode
    ? `S${info.episode.season}:E${info.episode.number} “${info.episode.name}”`
    : null;

  // ---- source -------------------------------------------------------------------------
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let cancelled = false;
    setError(null);
    setWaiting(true);
    hlsRef.current?.destroy();
    hlsRef.current = null;

    const attach = async () => {
      if (info.source.mode === 'hls' && !v.canPlayType('application/vnd.apple.mpegurl')) {
        const { default: HlsLib } = await import('hls.js');
        if (cancelled) return;
        if (!HlsLib.isSupported()) {
          setError('This browser cannot play converted streams.');
          return;
        }
        const hls = new HlsLib({ maxBufferLength: 30, startPosition: resumeAt.current || -1 });
        hls.on(HlsLib.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) hls.startLoad();
          else if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
          else setError('Playback failed. Try another quality.');
        });
        // A converted stream grows while ffmpeg works. If the resume point isn't in the
        // playlist yet, jump there as soon as it is.
        const target = resumeAt.current;
        if (target > 0) {
          const onLevel = (_e: unknown, data: { details: { totalduration: number } }) => {
            if (data.details.totalduration > target + 1) {
              if (Math.abs(v.currentTime - target) > 3) v.currentTime = target;
              hls.off(HlsLib.Events.LEVEL_UPDATED, onLevel);
              hls.off(HlsLib.Events.LEVEL_LOADED, onLevel);
            }
          };
          hls.on(HlsLib.Events.LEVEL_LOADED, onLevel);
          hls.on(HlsLib.Events.LEVEL_UPDATED, onLevel);
        }
        hls.loadSource(info.source.url);
        hls.attachMedia(v);
        hlsRef.current = hls;
      } else {
        v.src = info.source.url;
      }
      v.play().catch(() => setPlaying(false));
    };
    void attach();
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [info.source.url, info.source.mode]);

  // Remote playback (Chromecast) works for plain files, not MSE streams.
  useEffect(() => {
    const v = video.current as
      | (HTMLVideoElement & {
          remote?: {
            watchAvailability: (cb: (a: boolean) => void) => Promise<number>;
            cancelWatchAvailability: (id?: number) => void;
          };
        })
      | null;
    if (!v?.remote || info.source.mode !== 'direct') {
      setCastable(false);
      return;
    }
    let id: number | undefined;
    v.remote
      .watchAvailability((a) => setCastable(a))
      .then((x) => (id = x))
      .catch(() => setCastable(false));
    return () => {
      void v.remote?.cancelWatchAvailability(id);
    };
  }, [info.source.mode]);

  // Subtitles: show the chosen text track.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    for (const track of Array.from(v.textTracks)) {
      track.mode =
        track.label === info.subtitles.find((s) => s.id === subtitle)?.label
          ? 'showing'
          : 'disabled';
    }
  }, [subtitle, info.subtitles]);

  // ---- progress -----------------------------------------------------------------------
  const save = useCallback(
    (keepalive = false) => {
      const v = video.current;
      if (info.live || info.source.mode === 'embed' || !info.title.id) return;
      if (!v || !Number.isFinite(v.currentTime) || v.currentTime < 5) return;
      const body = JSON.stringify({
        titleId: info.title.id,
        season: info.episode?.season ?? null,
        episode: info.episode?.number ?? null,
        positionSec: Math.round(v.currentTime),
        durationSec: Math.round(duration || v.duration || info.durationSec || 1),
        creditsStart: info.markers.creditsStart,
      });
      if (keepalive) {
        void fetch('/api/v1/progress', {
          method: 'PUT',
          keepalive: true,
          headers: { 'content-type': 'application/json', 'x-kb-csrf': '1' },
          body,
        });
      } else {
        void api('/progress', { method: 'PUT', body: JSON.parse(body) }).catch(() => undefined);
      }
    },
    [
      info.live,
      info.source.mode,
      info.title.id,
      info.episode,
      info.markers.creditsStart,
      info.durationSec,
      duration,
    ],
  );

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => save(), SAVE_EVERY_MS);
    return () => clearInterval(id);
  }, [playing, save]);

  useEffect(() => {
    const onHide = () => save(true);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      save(true);
    };
  }, [save]);

  // ---- controls visibility ------------------------------------------------------------
  const poke = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!video.current?.paused) {
        setControls(false);
        setMenu(null);
      }
    }, 3000);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(id);
  }, [flash]);

  // ---- actions ------------------------------------------------------------------------
  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }, []);

  const seekBy = useCallback(
    (d: number) => {
      const v = video.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min((v.duration || duration) - 1, v.currentTime + d));
      setFlash(d > 0 ? `+${d}s` : `${d}s`);
    },
    [duration],
  );

  const goFullscreen = useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await wrap.current?.requestFullscreen().catch(() => undefined);
  }, []);

  const playNext = useCallback(() => {
    if (!info.next) return;
    save();
    router.replace(`/watch/${info.title.slug}?s=${info.next.season}&e=${info.next.number}`);
  }, [info.next, info.title.slug, router, save]);

  const change = useCallback(
    async (patch: { quality?: string; audio?: number }) => {
      const v = video.current;
      resumeAt.current = v?.currentTime ?? 0;
      setMenu(null);
      const qs = new URLSearchParams({
        quality: patch.quality ?? info.quality,
        audio: String(patch.audio ?? info.audio),
      });
      if (info.episode) {
        qs.set('s', String(info.episode.season));
        qs.set('e', String(info.episode.number));
      }
      try {
        const next = await api<PlayInfo>(`/play/${info.title.slug}?${qs}`);
        setInfo(next);
        setToast(
          patch.quality
            ? `Quality: ${next.qualities.find((q) => q.id === next.quality)?.label ?? 'Auto'}`
            : `Audio: ${next.audioTracks[next.audio]?.label}`,
        );
      } catch (err) {
        setToast((err as Error).message);
      }
    },
    [info],
  );

  // ---- keyboard shortcuts -------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const v = video.current;
      if (!v) return;
      poke();
      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          toggle();
          break;
        case 'ArrowRight':
        case 'l':
          e.preventDefault();
          seekBy(10);
          break;
        case 'ArrowLeft':
        case 'j':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          v.volume = Math.min(1, v.volume + 0.1);
          v.muted = false;
          break;
        case 'ArrowDown':
          e.preventDefault();
          v.volume = Math.max(0, v.volume - 0.1);
          break;
        case 'm':
          v.muted = !v.muted;
          break;
        case 'f':
          void goFullscreen();
          break;
        case 'p':
          if (document.pictureInPictureElement) void document.exitPictureInPicture();
          else void v.requestPictureInPicture?.().catch(() => undefined);
          break;
        case 'c': {
          const ids = [null, ...info.subtitles.map((s) => s.id)];
          setSubtitle((cur) => ids[(ids.indexOf(cur) + 1) % ids.length] ?? null);
          break;
        }
        case 'n':
          playNext();
          break;
        case 'Escape':
          setMenu(null);
          break;
        default:
          if (/^[0-9]$/.test(e.key))
            v.currentTime = ((v.duration || duration) * Number(e.key)) / 10;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poke, toggle, seekBy, goFullscreen, playNext, info.subtitles, duration]);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // ---- skip intro / next episode ------------------------------------------------------
  const m = info.markers;
  const inIntro =
    m.introStart !== null && m.introEnd !== null && time >= m.introStart && time < m.introEnd;
  const inRecap = !inIntro && m.recapEnd !== null && time < m.recapEnd && time > 2;
  const nearEnd =
    !!info.next &&
    !nextDismissed &&
    duration > 0 &&
    (m.creditsStart !== null ? time >= m.creditsStart : duration > 120 && duration - time <= 25);

  // Countdown follows the playback position, so it pauses when the video pauses.
  const countdownFrom = m.creditsStart ?? Math.max(0, duration - 25);
  const countdown =
    nearEnd && info.autoplayNext
      ? Math.max(0, Math.ceil(NEXT_COUNTDOWN - (time - countdownFrom)))
      : null;

  useEffect(() => {
    if (countdown === 0) playNext();
  }, [countdown, playNext]);

  // ---- render -------------------------------------------------------------------------
  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  if (info.source.mode === 'embed') {
    return (
      <div ref={wrap} className="fixed inset-0 z-50 bg-black text-white">
        <iframe
          src={info.source.url}
          title={heading}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full border-0"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent p-4 sm:p-6">
          <button
            type="button"
            onClick={() => (history.length > 1 ? router.back() : router.push('/browse'))}
            aria-label="Back"
            className="pointer-events-auto rounded-full p-2 hover:bg-white/10"
          >
            <ArrowLeft className="size-7" />
          </button>
          <span className="ml-3 align-middle text-lg font-bold sm:text-xl">{heading}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrap}
      onMouseMove={poke}
      onTouchStart={poke}
      className={cn(
        'kb-player fixed inset-0 z-50 bg-black text-white select-none',
        !controls && playing && 'cursor-none',
        controls && 'kb-controls-on',
      )}
    >
      <video
        ref={video}
        className="absolute inset-0 h-full w-full"
        playsInline
        poster={t.backdrop ?? undefined}
        onClick={(e) => {
          // Desktop: click toggles play. Touch: double-tap left/right seeks.
          const now = Date.now();
          const x = e.clientX / window.innerWidth;
          if (
            lastTap.current &&
            now - lastTap.current.t < 300 &&
            matchMedia('(pointer: coarse)').matches
          ) {
            seekBy(x < 0.4 ? -10 : x > 0.6 ? 10 : 0);
            lastTap.current = null;
            return;
          }
          lastTap.current = { t: now, x };
          if (!matchMedia('(pointer: coarse)').matches) toggle();
        }}
        onDoubleClick={() => !matchMedia('(pointer: coarse)').matches && void goFullscreen()}
        onPlay={() => {
          setPlaying(true);
          poke();
        }}
        onPause={() => {
          setPlaying(false);
          setControls(true);
          save();
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration) && v.duration > 0 && info.source.mode === 'direct')
            setDuration(v.duration);
          if (info.source.mode === 'direct' && resumeAt.current > 0)
            v.currentTime = resumeAt.current;
          v.playbackRate = rate;
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setTime(v.currentTime);
          if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
        }}
        onVolumeChange={(e) => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onEnded={() => {
          save();
          if (info.next && info.autoplayNext) playNext();
        }}
        onError={() => setError('This video could not be played. Try another quality.')}
      >
        {info.subtitles.map((s) => (
          <track key={s.url} kind="subtitles" src={s.url} srcLang={s.lang} label={s.label} />
        ))}
      </video>

      {(waiting || !playing) && !error && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          {waiting ? (
            <Loader2 className="size-14 animate-spin text-white/80" aria-label="Loading" />
          ) : (
            <button
              type="button"
              onClick={toggle}
              className="pointer-events-auto grid size-20 place-items-center rounded-full bg-black/50 backdrop-blur"
              aria-label="Play"
            >
              <Play className="size-9 fill-white" />
            </button>
          )}
        </div>
      )}
      {flash && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-3xl font-bold drop-shadow-lg">
          {flash}
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center">
          <div>
            <p className="text-lg">{error}</p>
            <div className="mt-4 flex justify-center gap-3">
              {info.qualities.length > 1 && (
                <button
                  type="button"
                  onClick={() => void change({ quality: '720' })}
                  className="rounded-md bg-white px-4 py-2 font-semibold text-black"
                >
                  Try 720p
                </button>
              )}
              <button
                type="button"
                onClick={() => router.back()}
                className="rounded-md bg-white/15 px-4 py-2 font-semibold"
              >
                Go back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top bar */}
      <div
        className={cn(
          'absolute inset-x-0 top-0 flex items-center gap-4 bg-gradient-to-b from-black/80 to-transparent p-4 transition-opacity duration-300 sm:p-6',
          controls ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <button
          type="button"
          onClick={() => (history.length > 1 ? router.back() : router.push('/browse'))}
          aria-label="Back"
          className="rounded-full p-2 hover:bg-white/10"
        >
          <ArrowLeft className="size-7" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold sm:text-xl">{heading}</p>
          {sub && <p className="truncate text-sm text-white/75">{sub}</p>}
        </div>
      </div>

      {toast && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-sm backdrop-blur">
          {toast}
          {toast.startsWith('Resumed') && (
            <button
              type="button"
              className="ml-3 font-semibold underline"
              onClick={() => {
                if (video.current) video.current.currentTime = 0;
                setToast(null);
              }}
            >
              Start over
            </button>
          )}
        </div>
      )}

      {/* Skip intro / recap */}
      {(inIntro || inRecap) && (
        <button
          type="button"
          onClick={() => {
            if (video.current) video.current.currentTime = inIntro ? m.introEnd! : m.recapEnd!;
          }}
          className="absolute right-6 bottom-32 rounded-md border-2 border-white/80 bg-black/50 px-5 py-2.5 text-base font-semibold backdrop-blur hover:bg-white hover:text-black sm:right-10"
        >
          {inIntro ? 'Skip Intro' : 'Skip Recap'}
        </button>
      )}

      {/* Next episode */}
      {nearEnd && info.next && (
        <div className="absolute right-6 bottom-32 w-72 overflow-hidden rounded-lg bg-black/80 shadow-2xl ring-1 ring-white/20 backdrop-blur sm:right-10">
          <div className="p-4">
            <p className="text-xs tracking-wider text-white/60 uppercase">Next episode</p>
            <p className="mt-1 font-semibold">
              E{info.next.number} · {info.next.name}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={playNext}
                className="relative flex-1 overflow-hidden rounded-md bg-white px-3 py-2 text-sm font-semibold text-black"
              >
                {countdown !== null && (
                  <span
                    className="absolute inset-y-0 left-0 bg-black/15 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${((NEXT_COUNTDOWN - countdown) / NEXT_COUNTDOWN) * 100}%` }}
                  />
                )}
                <span className="relative">
                  {countdown !== null ? `Play in ${countdown}s` : 'Play next'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setNextDismissed(true)}
                className="rounded-md bg-white/15 px-3 py-2 text-sm"
              >
                Watch credits
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom controls */}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 pt-16 pb-4 transition-opacity duration-300 sm:px-8 sm:pb-6',
          controls ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        {info.live ? (
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden /> LIVE
          </div>
        ) : (
          <div className="flex items-center gap-3 text-sm tabular-nums">
            <span>{fmt(time)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(duration, 1)}
              step={1}
              value={Math.min(time, duration)}
              onChange={(e) => {
                const v = video.current;
                if (v) v.currentTime = Number(e.target.value);
                setTime(Number(e.target.value));
              }}
              aria-label="Seek"
              aria-valuetext={`${fmt(time)} of ${fmt(duration)}`}
              className="kb-seek h-1.5 flex-1 cursor-pointer appearance-none rounded-full"
              style={{
                background: `linear-gradient(to right, var(--primary) ${pct}%, rgba(255,255,255,.45) ${pct}%, rgba(255,255,255,.45) ${bufPct}%, rgba(255,255,255,.2) ${bufPct}%)`,
              }}
            />
            <span>-{fmt(Math.max(0, duration - time))}</span>
          </div>
        )}
        <div className="mt-3 flex items-center gap-1 sm:gap-2">
          <Ctl label={playing ? 'Pause (k)' : 'Play (k)'} onClick={toggle}>
            {playing ? <Pause className="fill-white" /> : <Play className="fill-white" />}
          </Ctl>
          {!info.live && (
            <>
              <Ctl label="Back 10 seconds (←)" onClick={() => seekBy(-10)}>
                <RotateCcw />
              </Ctl>
              <Ctl label="Forward 10 seconds (→)" onClick={() => seekBy(10)}>
                <RotateCw />
              </Ctl>
            </>
          )}
          <div className="group/vol hidden items-center sm:flex">
            <Ctl
              label={muted ? 'Unmute (m)' : 'Mute (m)'}
              onClick={() => video.current && (video.current.muted = !video.current.muted)}
            >
              <VolIcon />
            </Ctl>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = video.current;
                if (!v) return;
                v.volume = Number(e.target.value);
                v.muted = v.volume === 0;
              }}
              aria-label="Volume"
              className="kb-seek h-1 w-0 cursor-pointer appearance-none rounded-full bg-white/40 opacity-0 transition-all group-hover/vol:w-24 group-hover/vol:opacity-100 focus:w-24 focus:opacity-100"
            />
          </div>
          <div className="min-w-0 flex-1 truncate px-2 text-center text-sm text-white/80 sm:text-base">
            {heading}
            {sub && <span className="text-white/60"> · {sub}</span>}
          </div>
          {info.next && (
            <Ctl label="Next episode (n)" onClick={playNext}>
              <SkipForward />
            </Ctl>
          )}
          {info.subtitles.length > 0 && (
            <Ctl
              label="Subtitles (c)"
              onClick={() => setMenu(menu === 'subtitles' ? null : 'subtitles')}
              active={menu === 'subtitles' || !!subtitle}
            >
              <Captions />
            </Ctl>
          )}
          <Ctl
            label="Settings"
            onClick={() => setMenu(menu === 'settings' ? null : 'settings')}
            active={menu === 'settings'}
          >
            <Settings />
          </Ctl>
          {castable && (
            <Ctl
              label="Cast to TV"
              onClick={() =>
                void (
                  video.current as HTMLVideoElement & { remote?: { prompt: () => Promise<void> } }
                )?.remote
                  ?.prompt()
                  .catch(() => undefined)
              }
            >
              <Cast />
            </Ctl>
          )}
          {
            <Ctl
              label="Picture in picture (p)"
              onClick={() =>
                document.pictureInPictureElement
                  ? void document.exitPictureInPicture()
                  : void video.current?.requestPictureInPicture().catch(() => undefined)
              }
            >
              <PictureInPicture2 />
            </Ctl>
          }
          <Ctl
            label={fullscreen ? 'Exit full screen (f)' : 'Full screen (f)'}
            onClick={() => void goFullscreen()}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </Ctl>
        </div>
      </div>

      {menu && (
        <div
          role="menu"
          className="absolute right-4 bottom-28 max-h-[60vh] w-72 overflow-y-auto rounded-xl bg-zinc-900/95 p-2 text-sm shadow-2xl ring-1 ring-white/10 backdrop-blur sm:right-8"
        >
          {menu === 'subtitles' && (
            <MenuGroup title="Subtitles">
              <MenuItem selected={subtitle === null} onClick={() => setSubtitle(null)}>
                Off
              </MenuItem>
              {info.subtitles.map((s) => (
                <MenuItem key={s.id} selected={subtitle === s.id} onClick={() => setSubtitle(s.id)}>
                  {s.label}
                </MenuItem>
              ))}
            </MenuGroup>
          )}
          {menu === 'settings' && (
            <>
              {info.qualities.length > 1 && (
                <MenuGroup title="Quality">
                  {info.qualities.map((q) => (
                    <MenuItem
                      key={q.id}
                      selected={(info.quality === 'auto' ? 'orig' : info.quality) === q.id}
                      onClick={() => void change({ quality: q.id })}
                    >
                      {q.label}
                    </MenuItem>
                  ))}
                </MenuGroup>
              )}
              {info.audioTracks.length > 1 && (
                <MenuGroup title="Audio">
                  {info.audioTracks.map((a) => (
                    <MenuItem
                      key={a.index}
                      selected={info.audio === a.index}
                      onClick={() => void change({ audio: a.index })}
                    >
                      {a.label}
                    </MenuItem>
                  ))}
                </MenuGroup>
              )}
              <MenuGroup title="Speed">
                <div className="flex flex-wrap gap-1 px-2 pb-1">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setRate(s);
                        if (video.current) video.current.playbackRate = s;
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-1',
                        rate === s ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20',
                      )}
                    >
                      {s === 1 ? 'Normal' : `${s}×`}
                    </button>
                  ))}
                </div>
              </MenuGroup>
              <p className="px-2 pt-2 text-xs text-white/50">
                Keys: space play · ←/→ 10s · ↑/↓ volume · f full screen · c subtitles · n next · 0–9
                jump
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Ctl({
  children,
  label,
  onClick,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/15 [&_svg]:size-6 sm:size-11 sm:[&_svg]:size-7',
        active && 'text-primary',
      )}
    >
      {children}
    </button>
  );
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="py-1">
      <p className="px-2 py-1.5 text-xs font-semibold tracking-wider text-white/50 uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}

function MenuItem({
  children,
  selected,
  onClick,
}: {
  children: React.ReactNode;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-white/10"
    >
      <Check className={cn('size-4', !selected && 'invisible')} />
      {children}
    </button>
  );
}
