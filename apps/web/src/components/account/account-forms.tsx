'use client';

import { Button, FieldError, Input, Label } from '@kuchbhi/ui';
import { Check, Loader2, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';

function useSubmit(run: (f: FormData) => Promise<void>) {
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({
    busy: false,
    error: null,
    done: false,
  });
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setState({ busy: true, error: null, done: false });
    try {
      await run(new FormData(form));
      form.reset();
      setState({ busy: false, error: null, done: true });
    } catch (err) {
      setState({ busy: false, error: (err as Error).message, done: false });
    }
  };
  return { ...state, onSubmit };
}

export function AccountForms({ hasAccountPin }: { hasAccountPin: boolean }) {
  const router = useRouter();

  const pin = useSubmit(async (f) => {
    if (f.get('pin') !== f.get('pin2')) throw new Error('PINs do not match');
    await api('/account/pin', {
      method: 'PUT',
      body: { password: f.get('password'), pin: f.get('pin') },
    });
    router.refresh();
  });
  const pwd = useSubmit(async (f) => {
    if (f.get('next') !== f.get('next2')) throw new Error('New passwords do not match');
    await api('/account/password', {
      method: 'PUT',
      body: { current: f.get('current'), next: f.get('next') },
    });
  });

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-xl border p-5">
        <h2 className="text-lg font-bold">Account PIN</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {hasAccountPin ? 'Set. ' : 'Not set. '}
          Needed to leave a Kids profile, so kids can&apos;t switch to grown-up profiles.
        </p>
        <form onSubmit={pin.onSubmit} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="space-y-2 sm:col-span-3">
            <Label htmlFor="pin-password">Account password</Label>
            <Input
              id="pin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pin-new">New PIN</Label>
            <Input
              id="pin-new"
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pin-new2">Repeat PIN</Label>
            <Input
              id="pin-new2"
              name="pin2"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={pin.busy}>
              {pin.busy ? <Loader2 className="animate-spin" /> : pin.done && <Check />}{' '}
              {hasAccountPin ? 'Change PIN' : 'Set PIN'}
            </Button>
          </div>
          <div className="sm:col-span-3">
            <FieldError>{pin.error}</FieldError>
          </div>
        </form>
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="text-lg font-bold">Password</h2>
        <form onSubmit={pwd.onSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pw-current">Current password</Label>
            <Input
              id="pw-current"
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw-next">New password</Label>
            <Input
              id="pw-next"
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw-next2">Repeat new password</Label>
            <Input
              id="pw-next2"
              name="next2"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={pwd.busy}>
              {pwd.busy && <Loader2 className="animate-spin" />} Change password
            </Button>
            {pwd.done && <span className="text-sm text-green-400">Password changed</span>}
            <FieldError>{pwd.error}</FieldError>
          </div>
        </form>
      </section>

      <Button variant="outline" onClick={signOut}>
        <LogOut /> Sign out
      </Button>
    </div>
  );
}
