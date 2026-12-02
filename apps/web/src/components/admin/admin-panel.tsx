'use client';

import { Button, FieldError, Input, Label, Switch } from '@kuchbhi/ui';
import { Check, Copy, Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';

export interface AdminInvite {
  id: string;
  email: string | null;
  adultConfirmed: boolean;
  expiresAt: string;
  expired: boolean;
  usedAt: string | null;
  usedBy: { name: string } | null;
  createdAt: string;
}
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'MEMBER';
  adultConfirmed: boolean;
  disabled: boolean;
  lastLoginAt: string | null;
}

const date = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function AdminPanel({
  invites,
  users,
  meId,
}: {
  invites: AdminInvite[];
  users: AdminUser[];
  meId: string;
}) {
  const router = useRouter();
  const [adult, setAdult] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function createInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ link: string }>('/admin/invites', {
        method: 'POST',
        body: { email: new FormData(form).get('email') || undefined, adultConfirmed: adult },
      });
      setLink(res.link);
      setCopied(false);
      form.reset();
      setAdult(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  async function updateUser(
    id: string,
    body: Partial<Pick<AdminUser, 'adultConfirmed' | 'disabled'>>,
  ) {
    await api(`/admin/users/${id}`, { method: 'PATCH', body });
    router.refresh();
  }

  async function revoke(id: string) {
    await api(`/admin/invites/${id}`, { method: 'DELETE' });
    router.refresh();
  }

  return (
    <div className="space-y-10">
      <section className="rounded-xl border p-5">
        <h2 className="text-lg font-bold">Invite a friend</h2>
        <form onSubmit={createInvite} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="inv-email">Their email (optional)</Label>
            <Input
              id="inv-email"
              name="email"
              type="email"
              placeholder="Leave empty to let them choose"
            />
          </div>
          <label className="flex items-center justify-between gap-4 rounded-lg bg-muted p-3">
            <span>
              <span className="font-medium">I confirm this person is 18 or older</span>
              <span className="block text-sm text-muted-foreground">
                Lets them turn on the 18+ section for their profiles.
              </span>
            </span>
            <Switch checked={adult} onCheckedChange={setAdult} aria-label="Confirmed 18+" />
          </label>
          <FieldError>{error}</FieldError>
          <Button type="submit" variant="brand" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Create invite link
          </Button>
        </form>
        {link && (
          <div className="mt-4 rounded-lg border border-primary/40 bg-primary/10 p-3">
            <p className="text-sm">
              Send this link. It works once and expires in 7 days. It won&apos;t be shown again.
            </p>
            <div className="mt-2 flex gap-2">
              <Input
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-sm"
              />
              <Button type="button" variant="secondary" onClick={copy} aria-label="Copy link">
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold">People ({users.length})</h2>
        <ul className="mt-3 divide-y rounded-xl border">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {u.name}{' '}
                  {u.role === 'ADMIN' && (
                    <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 text-xs text-primary">
                      Admin
                    </span>
                  )}
                  {u.disabled && (
                    <span className="ml-1 rounded bg-destructive/20 px-1.5 py-0.5 text-xs text-destructive">
                      Disabled
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {u.email} ·{' '}
                  {u.lastLoginAt
                    ? `last seen ${date.format(new Date(u.lastLoginAt))}`
                    : 'never signed in'}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  18+
                  <Switch
                    checked={u.adultConfirmed}
                    onCheckedChange={(v) => updateUser(u.id, { adultConfirmed: v })}
                    aria-label={`${u.name} confirmed 18+`}
                  />
                </label>
                {u.id !== meId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => updateUser(u.id, { disabled: !u.disabled })}
                  >
                    {u.disabled ? 'Enable' : 'Disable'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-bold">Invites</h2>
        {invites.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No invites yet.</p>
        ) : (
          <ul className="mt-3 divide-y rounded-xl border">
            {invites.map((i) => {
              const status = i.usedAt
                ? `Used by ${i.usedBy?.name ?? 'someone'}`
                : i.expired
                  ? 'Expired'
                  : `Open until ${date.format(new Date(i.expiresAt))}`;
              return (
                <li key={i.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">
                      {i.email ?? 'Any email'}
                      {i.adultConfirmed && ' · 18+'}
                    </p>
                    <p className="text-sm text-muted-foreground">{status}</p>
                  </div>
                  {!i.usedAt && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => revoke(i.id)}
                      aria-label="Revoke invite"
                    >
                      <Trash2 /> Revoke
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
