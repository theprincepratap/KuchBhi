import { cn } from '@kuchbhi/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/browse/app-header';
import { BrowseShell } from '@/components/browse/browse-shell';
import { AdminPanel, type AdminInvite, type AdminUser } from '@/components/admin/admin-panel';
import {
  ActivityTab,
  CategoriesTab,
  LibraryTab,
  type Overview,
  OverviewTab,
  ReportsTab,
} from '@/components/admin/admin-tabs';
import { getMe, serverApi } from '@/lib/api-server';

export const metadata: Metadata = { title: 'Admin' };

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'library', label: 'Library' },
  { id: 'reports', label: 'Reports' },
  { id: 'categories', label: 'Categories' },
  { id: 'people', label: 'People & invites' },
  { id: 'activity', label: 'Activity' },
] as const;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.user.role !== 'ADMIN' || me.profile?.isKids) redirect('/browse');
  const { tab = 'overview' } = await searchParams;
  const lists = me.profile
    ? await serverApi<{ myList: string[]; ratings: Record<string, number> }>('/v1/me/lists')
    : { myList: [], ratings: {} };

  let content: React.ReactNode;
  if (tab === 'people') {
    const [{ invites }, { users }] = await Promise.all([
      serverApi<{ invites: AdminInvite[] }>('/v1/admin/invites'),
      serverApi<{ users: AdminUser[] }>('/v1/admin/users'),
    ]);
    content = <AdminPanel invites={invites} users={users} meId={me.user.id} />;
  } else if (tab === 'library') content = <LibraryTab />;
  else if (tab === 'reports') content = <ReportsTab />;
  else if (tab === 'categories') content = <CategoriesTab />;
  else if (tab === 'activity') content = <ActivityTab />;
  else content = <OverviewTab initial={await serverApi<Overview>('/v1/admin/overview')} />;

  const body = (
    <main id="main" className="mx-auto max-w-6xl px-4 pt-24 pb-24 sm:px-8">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">Admin</h1>
      <nav
        aria-label="Admin sections"
        className="scrollbar-none mt-5 mb-8 flex gap-1 overflow-x-auto border-b"
      >
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin?tab=${t.id}`}
            aria-current={tab === t.id ? 'page' : undefined}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm',
              tab === t.id
                ? 'border-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {content}
    </main>
  );
  if (!me.profile) return body;
  return (
    <BrowseShell lists={lists} autoplay={false}>
      <AppHeader me={{ ...me, profile: me.profile }} />
      {body}
    </BrowseShell>
  );
}
