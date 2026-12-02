'use client';

import { Dialog } from '@kuchbhi/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { Lock, LockOpen } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PinPad } from '@/components/common/pin-pad';
import { api } from '@/lib/api-client';
import type { ApiCategory } from '@/lib/api-types';

export function CategoryTiles({
  categories,
  adultLocked,
  adultUnlocked,
  adultSetupHref,
  layout = 'grid',
}: {
  /** Profile may use 18+ but hasn't switched it on: show a tile leading to the setting. */
  adultSetupHref?: string | null;
  layout?: 'grid' | 'row';
  categories: Pick<
    ApiCategory,
    'slug' | 'name' | 'icon' | 'gradient' | 'description' | 'requiresAdult'
  >[];
  /** Profile has 18+ enabled but it's locked: show a locked tile. */
  adultLocked: boolean;
  adultUnlocked: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unlock(pin: string) {
    setError(null);
    try {
      await api('/adult/unlock', { method: 'POST', body: { pin } });
      setUnlocking(false);
      router.refresh();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  }

  async function lock() {
    await api('/adult/lock', { method: 'POST' });
    router.refresh();
  }

  const tile =
    'group relative flex aspect-[16/10] w-full flex-col justify-end overflow-hidden rounded-2xl p-4 text-left text-white shadow-lg ring-offset-2 ring-offset-background transition-transform duration-300 hover:scale-[1.03] focus-visible:scale-[1.03] focus-visible:ring-3 focus-visible:ring-white focus-visible:outline-none sm:p-5';

  return (
    <>
      <ul
        data-row
        className={
          layout === 'row'
            ? 'scrollbar-none flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 py-2 sm:scroll-px-8 sm:px-8 [&>li]:w-[11rem] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-[14rem]'
            : 'mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5'
        }
      >
        {categories.map((c, i) => (
          <motion.li
            key={c.slug}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
          >
            <Link
              data-card
              href={`/category/${c.slug}`}
              className={tile}
              style={{
                backgroundImage: `linear-gradient(135deg, ${c.gradient[0]}, ${c.gradient[1]})`,
              }}
            >
              <span
                aria-hidden
                className="absolute -top-3 -right-2 text-7xl opacity-35 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12 sm:text-8xl"
              >
                {c.icon}
              </span>
              <span className="text-lg font-bold drop-shadow sm:text-xl">{c.name}</span>
              {c.description && (
                <span className="mt-0.5 line-clamp-1 hidden text-sm text-white/80 sm:block">
                  {c.description}
                </span>
              )}
            </Link>
            {c.requiresAdult && adultUnlocked && (
              <button
                type="button"
                onClick={lock}
                className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <LockOpen className="size-3.5" /> Unlocked. Lock now
              </button>
            )}
          </motion.li>
        ))}
        {adultSetupHref && (
          <li>
            <Link
              data-card
              href={adultSetupHref}
              className={`${tile} bg-gradient-to-br from-zinc-800 to-zinc-900`}
            >
              <span
                aria-hidden
                className="absolute -top-3 -right-2 text-7xl opacity-20 sm:text-8xl"
              >
                🔞
              </span>
              <span className="flex items-center gap-2 text-lg font-bold sm:text-xl">18+</span>
              <span className="mt-0.5 hidden text-sm text-white/70 sm:block">
                Not set up. Tap to turn it on with a PIN.
              </span>
            </Link>
          </li>
        )}
        {adultLocked && (
          <li>
            <button
              type="button"
              onClick={() => setUnlocking(true)}
              className={`${tile} bg-gradient-to-br from-zinc-800 to-zinc-900`}
            >
              <span
                aria-hidden
                className="absolute -top-3 -right-2 text-7xl opacity-20 sm:text-8xl"
              >
                🔞
              </span>
              <span className="flex items-center gap-2 text-lg font-bold sm:text-xl">
                <Lock className="size-5" /> 18+
              </span>
              <span className="mt-0.5 hidden text-sm text-white/70 sm:block">
                Locked. Enter your 18+ PIN.
              </span>
            </button>
          </li>
        )}
      </ul>
      <Dialog
        open={unlocking}
        onClose={() => setUnlocking(false)}
        title="Unlock 18+"
        description="Enter your 18+ PIN. It locks again after an hour or when you switch profiles."
      >
        {unlocking && <PinPad onComplete={unlock} error={error} label="18+ PIN" />}
      </Dialog>
    </>
  );
}
