'use client';

import { Button, cn, Dialog, FieldError, Input, Label, Switch } from '@kuchbhi/ui';
import { ArrowLeft, Loader2, Lock, ShieldAlert, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar } from '@/components/common/avatar';
import { MaturityControl } from './maturity-control';
import { api } from '@/lib/api-client';
import type { ApiProfile, ApiUser } from '@/lib/api-types';
import { avatars } from '@/lib/avatars';

type Confirm = 'pin-set' | 'pin-remove' | 'adult-on' | 'adult-off' | 'delete' | null;

export function ProfileForm({
  user,
  profile,
  canDelete,
}: {
  user: ApiUser;
  profile?: ApiProfile;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const editing = !!profile;
  const [name, setName] = useState(profile?.name ?? '');
  const [avatar, setAvatar] = useState(profile?.avatar ?? 'avatar-2');
  const [isKids, setIsKids] = useState(profile?.isKids ?? false);
  const [keepAdultHistory, setKeepAdultHistory] = useState(profile?.adultKeepHistory ?? false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const kidsNeedsPin = isKids && !profile?.isKids && !user.hasAccountPin;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await api(`/profiles/${profile.id}`, {
          method: 'PATCH',
          body: {
            name,
            avatar,
            isKids,
            ...(profile.adultEnabled ? { adultKeepHistory: keepAdultHistory } : {}),
          },
        });
      } else {
        await api('/profiles', { method: 'POST', body: { name, avatar, isKids } });
      }
      router.push('/profiles?manage=1');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <Link
        href="/profiles?manage=1"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Profiles
      </Link>
      <h1 className="mt-4 font-display text-3xl font-bold sm:text-4xl">
        {editing ? 'Edit profile' : 'Add a profile'}
      </h1>

      <form onSubmit={save} className="mt-8 space-y-8">
        <div className="flex items-center gap-5">
          <Avatar
            id={avatar}
            className="w-24 shrink-0 rounded-xl sm:w-28"
            emojiClassName="text-5xl"
          />
          <div className="flex-1 space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={30}
              required
              autoFocus={!editing}
            />
          </div>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Avatar</legend>
          <div className="mt-3 grid grid-cols-6 gap-3">
            {avatars.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAvatar(a.id)}
                aria-pressed={avatar === a.id}
                aria-label={`Avatar ${a.emoji}`}
                className={cn(
                  'rounded-lg transition-all',
                  avatar === a.id
                    ? 'ring-3 ring-white ring-offset-2 ring-offset-background'
                    : 'opacity-70 hover:opacity-100',
                )}
              >
                <Avatar id={a.id} className="w-full" emojiClassName="text-2xl sm:text-3xl" />
              </button>
            ))}
          </div>
        </fieldset>

        <Row
          title="Kids profile"
          body="Only shows titles rated for kids. Leaving it needs the account PIN."
        >
          <Switch checked={isKids} onCheckedChange={setIsKids} aria-label="Kids profile" />
        </Row>
        {kidsNeedsPin && (
          <p className="-mt-5 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-300">
            Set an account PIN first on the{' '}
            <Link href="/account" className="underline">
              Account page
            </Link>
            . It stops kids from switching to grown-up profiles.
          </p>
        )}

        <FieldError>{error}</FieldError>
        <div className="flex gap-3">
          <Button
            type="submit"
            variant="brand"
            size="lg"
            disabled={busy || !name.trim() || kidsNeedsPin}
          >
            {busy && <Loader2 className="animate-spin" />} {editing ? 'Save' : 'Create profile'}
          </Button>
          <Button asChild type="button" variant="secondary" size="lg">
            <Link href="/profiles?manage=1">Cancel</Link>
          </Button>
        </div>
      </form>

      {editing && (
        <div className="mt-12 space-y-4 border-t pt-8">
          <h2 className="text-lg font-bold">Locks and controls</h2>
          <Row
            title={
              <span className="flex items-center gap-2">
                <Lock className="size-4" /> Profile PIN
              </span>
            }
            body={
              profile.hasPin
                ? 'A 4-digit PIN is needed to open this profile.'
                : 'Anyone on this account can open this profile.'
            }
          >
            {profile.hasPin ? (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirm('pin-set')}>
                  Change
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirm('pin-remove')}>
                  Remove
                </Button>
              </div>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setConfirm('pin-set')}>
                Add PIN
              </Button>
            )}
          </Row>

          {user.adultConfirmed && !profile.isKids && !profile.maxMaturity && (
            <>
              <Row
                title={
                  <span id="adult" className="flex scroll-mt-28 items-center gap-2">
                    <ShieldAlert className="size-4 text-rose-400" /> 18+ section
                  </span>
                }
                body={
                  profile.adultEnabled
                    ? 'On. Opening it needs its own PIN and it locks again after an hour or when you switch profiles.'
                    : 'Off. When on, an 18+ category appears that opens only with a separate PIN.'
                }
              >
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirm(profile.adultEnabled ? 'adult-off' : 'adult-on')}
                >
                  {profile.adultEnabled ? 'Turn off' : 'Turn on'}
                </Button>
              </Row>
              {profile.adultEnabled && (
                <Row
                  title="Keep 18+ in history"
                  body="Off: 18+ titles never show in Continue Watching or history."
                >
                  <Switch
                    checked={keepAdultHistory}
                    onCheckedChange={async (v) => {
                      setKeepAdultHistory(v);
                      try {
                        await api(`/profiles/${profile.id}`, {
                          method: 'PATCH',
                          body: { adultKeepHistory: v },
                        });
                      } catch (err) {
                        setKeepAdultHistory(!v);
                        setError((err as Error).message);
                      }
                    }}
                    aria-label="Keep 18+ in history"
                  />
                </Row>
              )}
            </>
          )}

          {!profile.isKids && <MaturityControl user={user} profile={profile} />}

          {canDelete && (
            <Row
              title="Delete profile"
              body="Removes its list, history and ratings. This can't be undone."
            >
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => setConfirm('delete')}
              >
                <Trash2 /> Delete
              </Button>
            </Row>
          )}
          <SecureAction profile={profile} action={confirm} onClose={() => setConfirm(null)} />
        </div>
      )}
    </main>
  );
}

function Row({
  title,
  body,
  children,
}: {
  title: React.ReactNode;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-card p-4">
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
      </div>
      {children}
    </div>
  );
}

const TITLES: Record<Exclude<Confirm, null>, string> = {
  'pin-set': 'Set profile PIN',
  'pin-remove': 'Remove profile PIN',
  'adult-on': 'Turn on the 18+ section',
  'adult-off': 'Turn off the 18+ section',
  delete: 'Delete this profile?',
};

/** Actions that need the account password (and sometimes a new PIN). */
function SecureAction({
  profile,
  action,
  onClose,
}: {
  profile: ApiProfile;
  action: Confirm;
  onClose: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsPin = action === 'pin-set' || action === 'adult-on';

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password') ?? '');
    const pin = String(f.get('pin') ?? '');
    if (needsPin && pin !== f.get('pin2')) return setError('PINs do not match');
    setBusy(true);
    setError(null);
    try {
      if (action === 'pin-set')
        await api(`/profiles/${profile.id}/pin`, { method: 'PUT', body: { password, pin } });
      if (action === 'pin-remove')
        await api(`/profiles/${profile.id}/pin`, { method: 'PUT', body: { password, pin: null } });
      if (action === 'adult-on')
        await api(`/profiles/${profile.id}/adult`, {
          method: 'PUT',
          body: { enabled: true, password, adultPin: pin },
        });
      if (action === 'adult-off')
        await api(`/profiles/${profile.id}/adult`, {
          method: 'PUT',
          body: { enabled: false, password },
        });
      if (action === 'delete') {
        await api(`/profiles/${profile.id}`, { method: 'DELETE' });
        router.push('/profiles?manage=1');
      }
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={!!action}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title={action ? TITLES[action] : ''}
      description={
        action === 'adult-on'
          ? 'Choose a PIN that only you know. It is separate from the profile and account PINs.'
          : action === 'delete'
            ? `${profile.name}'s list, history and ratings will be removed.`
            : 'Confirm with your account password.'
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {action !== 'delete' && (
          <div className="space-y-2">
            <Label htmlFor="sa-password">Account password</Label>
            <Input
              id="sa-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
          </div>
        )}
        {needsPin && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sa-pin">New 4-digit PIN</Label>
              <Input
                id="sa-pin"
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sa-pin2">Repeat PIN</Label>
              <Input
                id="sa-pin2"
                name="pin2"
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                required
              />
            </div>
          </div>
        )}
        <FieldError>{error}</FieldError>
        <Button
          type="submit"
          variant={action === 'delete' ? 'default' : 'brand'}
          className={cn('w-full', action === 'delete' && 'bg-destructive hover:bg-destructive/90')}
          disabled={busy}
        >
          {busy && <Loader2 className="animate-spin" />}{' '}
          {action === 'delete' ? 'Delete profile' : 'Confirm'}
        </Button>
      </form>
    </Dialog>
  );
}
