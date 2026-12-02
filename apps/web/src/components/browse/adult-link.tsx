'use client';

import { Dialog } from '@kuchbhi/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { PinPad } from '@/components/common/pin-pad';
import { api } from '@/lib/api-client';
import type { AdultState } from '@/lib/adult';

/**
 * An entry point to the 18+ category: opens it when unlocked, asks for the 18+ PIN when
 * locked, and goes to the profile setting when it isn't switched on yet.
 */
export function AdultLink({
  state,
  profileId,
  className,
  children,
  role,
}: {
  state: AdultState;
  profileId: string;
  className?: string;
  children: ReactNode;
  role?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state === 'unlocked') {
    return (
      <Link href="/category/adult" className={className} role={role}>
        {children}
      </Link>
    );
  }
  if (state === 'setup') {
    return (
      <Link
        href={`/profiles/${profileId}/edit#adult`}
        className={className}
        role={role}
        title="Turn on the 18+ section for this profile"
      >
        {children}
      </Link>
    );
  }

  async function unlock(pin: string) {
    setError(null);
    try {
      await api('/adult/unlock', { method: 'POST', body: { pin } });
      setOpen(false);
      router.push('/category/adult');
      router.refresh();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} role={role}>
        {children}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Unlock 18+"
        description="Enter your 18+ PIN. It locks again after an hour or when you switch profiles."
      >
        {open && <PinPad onComplete={unlock} error={error} label="18+ PIN" />}
      </Dialog>
    </>
  );
}
