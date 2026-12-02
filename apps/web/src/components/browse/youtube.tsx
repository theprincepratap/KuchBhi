'use client';

import { cn } from '@kuchbhi/ui';
import { useEffect, useRef } from 'react';

/** Muted, chrome-less YouTube trailer (privacy-enhanced domain). */
export function YouTube({
  id,
  muted = true,
  className,
  onEnded,
  onPlaying,
  title = 'Trailer',
}: {
  id: string;
  muted?: boolean;
  className?: string;
  onEnded?: () => void;
  /** Fires once the video really plays (not just when the player loads). */
  onPlaying?: () => void;
  title?: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null);

  // Mute / unmute through the IFrame API without reloading the video.
  useEffect(() => {
    ref.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }),
      '*',
    );
  }, [muted]);

  useEffect(() => {
    if (!onEnded && !onPlaying) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        const state =
          data?.event === 'onStateChange'
            ? data.info
            : data?.event === 'infoDelivery'
              ? data.info?.playerState
              : undefined;
        if (state === 1) onPlaying?.();
        if (state === 0) onEnded?.();
      } catch {
        /* not ours */
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onEnded, onPlaying]);

  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    controls: '0',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    disablekb: '1',
    enablejsapi: '1',
    fs: '0',
  });
  return (
    <iframe
      ref={ref}
      title={title}
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`}
      allow="autoplay; encrypted-media; picture-in-picture"
      onLoad={() =>
        ref.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*')
      }
      className={cn('pointer-events-none border-0', className)}
      tabIndex={-1}
    />
  );
}
