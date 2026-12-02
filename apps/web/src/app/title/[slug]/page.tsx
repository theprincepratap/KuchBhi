import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppHeader } from '@/components/browse/app-header';
import { BrowseShell } from '@/components/browse/browse-shell';
import { TitlePageClient } from '@/components/title/title-page-client';
import { ServerApiError, serverApi } from '@/lib/api-server';
import type { RowItem, TitleDetail } from '@/lib/api-types';
import { requireBrowse } from '@/lib/browse-data';

type Data = { title: TitleDetail; similar: RowItem[] };

async function load(slug: string): Promise<Data> {
  try {
    return await serverApi<Data>(`/v1/titles/${encodeURIComponent(slug)}`);
  } catch (err) {
    if (err instanceof ServerApiError && err.status === 404) notFound();
    throw err;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug).catch(() => null);
  if (!data) return { title: 'Title' };
  return {
    title: data.title.name,
    description: data.title.overview.slice(0, 160),
    openGraph: data.title.images.backdrop ? { images: [data.title.images.backdrop] } : undefined,
    robots: { index: false },
  };
}

export default async function TitlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { me, lists, autoplay } = await requireBrowse();
  const { slug } = await params;
  const data = await load(slug);
  return (
    <BrowseShell lists={lists} autoplay={autoplay}>
      <AppHeader me={me} />
      <main id="main" className="mx-auto max-w-5xl pt-16 pb-24 sm:pt-20">
        <div className="overflow-hidden bg-card sm:rounded-xl">
          <TitlePageClient data={{ kind: 'library', ...data }} autoplay={autoplay} />
        </div>
      </main>
    </BrowseShell>
  );
}
