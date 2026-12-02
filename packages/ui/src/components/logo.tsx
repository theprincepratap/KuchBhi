import { cn } from '../lib/utils';

/** KuchBhi wordmark: play-glyph "K" mark + gradient wordmark. */
export function Logo({ className, withMark = true }: { className?: string; withMark?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-display font-extrabold tracking-tight',
        className,
      )}
    >
      {withMark && (
        <svg viewBox="0 0 32 32" aria-hidden="true" className="size-[1.4em]">
          <defs>
            <linearGradient id="kb-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--brand-from)" />
              <stop offset="1" stopColor="var(--brand-to)" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="8" fill="url(#kb-g)" />
          <path d="M12 9.5v13l11-6.5z" fill="#fff" />
        </svg>
      )}
      <span className="text-brand">KuchBhi</span>
    </span>
  );
}
