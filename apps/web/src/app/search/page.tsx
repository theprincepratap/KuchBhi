import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppHeader } from '@/components/browse/app-header';
import { BrowseShell } from '@/components/browse/browse-shell';
import { SearchClient } from '@/components/search/search-client';
import { serverApi } from '@/lib/api-server';
import type { RowItem } from '@/lib/api-types';
import { requireBrowse } from '@/lib/browse-data';

export const metadata: Metadata = { title: 'Search' };

export default async function SearchPage() {
  const { me, lists, autoplay } = await requireBrowse();
  const [{ recent }, popular] = await Promise.all([
    serverApi<{ recent: string[] }>('/v1/search/recent'),
    serverApi<{ items: (RowItem & { id: string })[] }>('/v1/titles?sort=popular&limit=12'),
  ]);
  return (
    <BrowseShell lists={lists} autoplay={autoplay}>
      <AppHeader me={me} />
      <main id="main" className="px-4 pt-24 pb-24 sm:px-8">
        <Suspense>
          <SearchClient
            initialRecent={recent}
            popular={popular.items.map((t) => ({
              ...t,
              key: `t:${t.id}`,
              tmdbId: null,
              inLibrary: true,
            }))}
            autoplay={autoplay}
            kids={me.profile.isKids}
          />
        </Suspense>
      </main>
    </BrowseShell>
  );
}
