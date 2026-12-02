'use client';

import { Button, FieldError, Input, Label } from '@kuchbhi/ui';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';

export function RegisterForm({ code, email }: { code: string; email: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (form.get('password') !== form.get('confirm')) return setError('Passwords do not match');
    setBusy(true);
    setError(null);
    try {
      await api('/auth/register', {
        method: 'POST',
        body: {
          code,
          name: form.get('name'),
          email: email ?? form.get('email'),
          password: form.get('password'),
        },
      });
      router.replace('/profiles');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" required maxLength={50} autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={email ?? undefined}
          readOnly={!!email}
          className={email ? 'opacity-70' : undefined}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">Repeat password</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <FieldError>{error}</FieldError>
      <Button type="submit" variant="brand" size="lg" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} Create account
      </Button>
    </form>
  );
}
