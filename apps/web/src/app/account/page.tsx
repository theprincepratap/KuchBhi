import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AccountForms } from '@/components/account/account-forms';
import { getMe } from '@/lib/api-server';
import { ArrowLeft } from 'lucide-react';

export const metadata: Metadata = { title: 'Account' };

export default async function AccountPage() {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.profile?.isKids) redirect('/browse');
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <Link
        href={me.profile ? '/browse' : '/profiles'}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back
      </Link>
      <h1 className="mt-4 font-display text-3xl font-bold sm:text-4xl">Account</h1>
      <dl className="mt-6 grid gap-3 rounded-xl bg-card p-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Name</dt>
          <dd className="font-semibold">{me.user.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Email</dt>
          <dd className="font-semibold break-all">{me.user.email}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Role</dt>
          <dd className="font-semibold">{me.user.role === 'ADMIN' ? 'Admin' : 'Member'}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">18+ confirmed</dt>
          <dd className="font-semibold">{me.user.adultConfirmed ? 'Yes' : 'No (ask the admin)'}</dd>
        </div>
      </dl>
      <AccountForms hasAccountPin={me.user.hasAccountPin} />
    </main>
  );
}
