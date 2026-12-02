'use client';

import { Button, cn, Dialog, Logo } from '@kuchbhi/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { Lock, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar } from '@/components/common/avatar';
import { PinPad } from '@/components/common/pin-pad';
import { api, ApiError } from '@/lib/api-client';
import type { ApiProfile } from '@/lib/api-types';

type PinAsk = { profile: ApiProfile; kind: 'profile' | 'account'; accountPin?: string };

export function ProfilePicker({
  profiles,
  max,
  currentId,
  onKids,
  isAdmin,
  initialManage,
}: {
  profiles: ApiProfile[];
  max: number;
  currentId: string | null;
  onKids: boolean;
  isAdmin: boolean;
  initialManage: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [manage, setManage] = useState(initialManage);
  const [ask, setAsk] = useState<PinAsk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function select(
    profile: ApiProfile,
    pins: { pin?: string; accountPin?: string } = {},
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const { profile: p } = await api<{ profile: ApiProfile }>(`/profiles/${profile.id}/select`, {
        method: 'POST',
        body: pins,
      });
      setAsk(null);
      router.push(p.onboarded ? '/browse' : '/onboarding');
      router.refresh();
      return true;
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Something went wrong';
      if (msg === 'ACCOUNT_PIN_REQUIRED') setAsk({ profile, kind: 'account' });
      else if (msg === 'PROFILE_PIN_REQUIRED')
        setAsk({ profile, kind: 'profile', accountPin: pins.accountPin });
      else setError(msg);
      setBusy(false);
      // Asking for a further PIN (e.g. account PIN accepted, profile PIN next) isn't a failure.
      return msg === 'PROFILE_PIN_REQUIRED' && !!pins.accountPin;
    }
  }

  function onPin(pin: string) {
    if (!ask) return Promise.resolve(false);
    if (ask.kind === 'account') return select(ask.profile, { accountPin: pin });
    return select(ask.profile, { pin, accountPin: ask.accountPin });
  }

  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-4 py-16">
      <div className="absolute top-5 left-4 sm:left-8">
        <Logo className="text-2xl" />
      </div>
      <h1 className="font-display text-3xl font-bold sm:text-5xl">
        {manage ? 'Manage profiles' : "Who's watching?"}
      </h1>
      <ul className="mt-10 flex max-w-4xl flex-wrap justify-center gap-5 sm:gap-8">
        {profiles.map((p, i) => (
          <motion.li
            key={p.id}
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            {manage ? (
              <Link
                href={`/profiles/${p.id}/edit`}
                className="group flex w-28 flex-col items-center gap-3 sm:w-36"
                aria-label={`Edit ${p.name}`}
              >
                <span className="relative block w-full">
                  <Avatar
                    id={p.avatar}
                    className="w-full rounded-xl opacity-60"
                    emojiClassName="text-6xl"
                  />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid size-12 place-items-center rounded-full border-2 border-white/80 bg-black/50 transition-transform group-hover:scale-110 group-focus-visible:scale-110">
                      <Pencil className="size-5 text-white" />
                    </span>
                  </span>
                </span>
                <ProfileName profile={p} />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void select(p)}
                disabled={busy}
                className="group flex w-28 flex-col items-center gap-3 sm:w-36"
              >
                <Avatar
                  id={p.avatar}
                  className={cn(
                    'w-full rounded-xl ring-offset-4 ring-offset-background transition-all group-hover:ring-4 group-hover:ring-white group-focus-visible:ring-4 group-focus-visible:ring-white',
                    p.id === currentId && 'ring-2 ring-white/40',
                  )}
                  emojiClassName="text-6xl"
                />
                <ProfileName profile={p} />
              </button>
            )}
          </motion.li>
        ))}
        {profiles.length < max && !onKids && (
          <li>
            <Link
              href="/profiles/new"
              className="group flex w-28 flex-col items-center gap-3 sm:w-36"
            >
              <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-muted-foreground/40 transition-colors group-hover:border-white group-hover:bg-white/5 group-focus-visible:border-white">
                <Plus className="size-10 text-muted-foreground group-hover:text-white" />
              </span>
              <span className="text-muted-foreground group-hover:text-white">Add profile</span>
            </Link>
          </li>
        )}
      </ul>
      {!ask && error && (
        <p role="alert" className="mt-6 text-destructive">
          {error}
        </p>
      )}
      <div className="mt-12 flex flex-wrap justify-center gap-3">
        {!onKids && (
          <Button
            variant="outline"
            size="lg"
            onClick={() => setManage((m) => !m)}
            className="uppercase tracking-widest"
          >
            {manage ? 'Done' : 'Manage profiles'}
          </Button>
        )}
        {!onKids && (
          <Button asChild variant="ghost" size="lg">
            <Link href="/account">Account</Link>
          </Button>
        )}
        {isAdmin && !onKids && (
          <Button asChild variant="ghost" size="lg">
            <Link href="/admin">Admin</Link>
          </Button>
        )}
      </div>

      <Dialog
        open={!!ask}
        onClose={() => {
          setAsk(null);
          setError(null);
        }}
        title={
          ask?.kind === 'account' ? 'Leaving the Kids profile' : `Enter ${ask?.profile.name}'s PIN`
        }
        description={
          ask?.kind === 'account'
            ? 'Enter the account PIN to switch to a grown-up profile.'
            : 'This profile is locked.'
        }
      >
        {ask && <PinPad key={`${ask.profile.id}-${ask.kind}`} onComplete={onPin} error={error} />}
      </Dialog>
    </main>
  );
}

function ProfileName({ profile }: { profile: ApiProfile }) {
  return (
    <span className="flex items-center gap-1.5 text-center text-base text-muted-foreground group-hover:text-white group-focus-visible:text-white sm:text-lg">
      {profile.name}
      {profile.hasPin && <Lock className="size-3.5" aria-label="PIN locked" />}
      {profile.isKids && (
        <span className="rounded bg-gradient-to-r from-green-500 to-yellow-400 px-1.5 text-[10px] font-bold text-black">
          KIDS
        </span>
      )}
    </span>
  );
}
