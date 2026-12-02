'use client';

import { Button, Dialog, FieldError, Input, Label } from '@kuchbhi/ui';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import type { ApiProfile, ApiUser } from '@/lib/api-types';

const OPTIONS = [
  { value: '', label: 'No limit' },
  { value: 'ADULT_GENERAL', label: 'Up to A (no 18+ section)' },
  { value: 'TEEN', label: 'Up to U/A 13+' },
] as const;

/** Parental control: cap a profile's maturity. Confirmed with the account PIN (or password). */
export function MaturityControl({ user, profile }: { user: ApiUser; profile: ApiProfile }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = profile.maxMaturity ?? '';

  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/profiles/${profile.id}/controls`, {
        method: 'PUT',
        body: {
          maxMaturity: pending || null,
          ...(user.hasAccountPin
            ? { accountPin: String(f.get('secret')) }
            : { password: String(f.get('secret')) }),
        },
      });
      setPending(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-card p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4" /> Maturity limit
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Parental control. Changing it needs the account {user.hasAccountPin ? 'PIN' : 'password'}.
        </p>
      </div>
      <select
        value={current}
        onChange={(e) => e.target.value !== current && setPending(e.target.value)}
        aria-label="Maturity limit"
        className="rounded-md border bg-muted px-3 py-2 text-sm"
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Dialog
        open={pending !== null}
        onClose={() => {
          setPending(null);
          setError(null);
        }}
        title="Change maturity limit"
        description={`Set ${profile.name} to “${OPTIONS.find((o) => o.value === pending)?.label}”.${pending ? ' This also turns off the 18+ section.' : ''}`}
      >
        <form onSubmit={confirm} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mc-secret">
              {user.hasAccountPin ? 'Account PIN' : 'Account password'}
            </Label>
            <Input
              id="mc-secret"
              name="secret"
              type="password"
              required
              autoFocus
              {...(user.hasAccountPin
                ? { inputMode: 'numeric' as const, maxLength: 4, pattern: '\\d{4}' }
                : { autoComplete: 'current-password' })}
            />
          </div>
          <FieldError>{error}</FieldError>
          <Button type="submit" variant="brand" className="w-full" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Confirm
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
