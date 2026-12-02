import type { Metadata } from 'next';
import Link from 'next/link';
import { AppHeader } from '@/components/browse/app-header';
import { BrowseShell } from '@/components/browse/browse-shell';
import { TitleCard } from '@/components/browse/title-card';
import { serverApi } from '@/lib/api-server';
import type { RowItem } from '@/lib/api-types';
import { requireBrowse } from '@/lib/browse-data';

export const metadata: Metadata = { title: 'My List' };

export default async function MyListPage() {
  const { me, lists, autoplay } = await requireBrowse();
  const { items } = await serverApi<{ items: RowItem[] }>('/v1/my-list');
  return (
    <BrowseShell lists={lists} autoplay={autoplay}>
      <AppHeader me={me} />
      <main id="main" className="px-4 pt-24 pb-20 sm:px-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">My List</h1>
        {items.length ? (
          <ul
            data-row
            className="mt-6 grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-3 sm:gap-x-3 lg:grid-cols-4 xl:grid-cols-6"
          >
            {items.map((t) => (
              <li key={t.key}>
                <TitleCard item={t} fluid autoplayPreviews={autoplay} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-muted-foreground">
            Nothing saved yet. Hover a title and press <span className="font-semibold">+</span> to
            add it here.{' '}
            <Link href="/browse" className="underline">
              Browse
            </Link>
          </p>
        )}
      </main>
    </BrowseShell>
  );
}
