import { Button } from '@kuchbhi/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AppHeader } from '@/components/browse/app-header';
import { AdultLink } from '@/components/browse/adult-link';
import { adultState } from '@/lib/adult';
import { BrowseShell } from '@/components/browse/browse-shell';
import { Hero } from '@/components/browse/hero';
import { Row } from '@/components/browse/row';
import { TitleCard } from '@/components/browse/title-card';
import { FilterBar } from '@/components/category/filter-bar';
import { ChannelGrid, type ChannelGroup } from '@/components/live/channel-grid';
import { SportsHub } from '@/components/live/sports-hub';
import { ServerApiError, serverApi } from '@/lib/api-server';
import type { HomeCategory, RowItem } from '@/lib/api-types';
import { requireBrowse } from '@/lib/browse-data';

type PageData = {
  category: HomeCategory;
  hero: RowItem | null;
  facets: { genres: string[]; languages: string[] };
  total: number;
};
type TitlesData = {
  items: (RowItem & { id: string })[];
  page: number;
  totalPages: number;
  total: number;
};
type DiscoverData = {
  items: {
    tmdbId: string;
    kind: string;
    name: string;
    year: number | null;
    overview: string;
    genres: string[];
    rating: number | null;
    images: RowItem['images'];
    inLibrary: string | null;
  }[];
};

const PAGE_SIZE = 36;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { me, lists, autoplay } = await requireBrowse();
  const { slug } = await params;
  const sp = await searchParams;

  let page: PageData;
  try {
    page = await serverApi<PageData>(`/v1/categories/${encodeURIComponent(slug)}/page`);
  } catch (err) {
    if (err instanceof ServerApiError && err.status === 404) {
      // The 18+ category is hidden until unlocked: offer to unlock (or set up) instead of a 404.
      const adult = slug === 'adult' ? adultState(me) : null;
      if (adult && adult !== 'unlocked') {
        return (
          <BrowseShell lists={lists} autoplay={autoplay}>
            <AppHeader me={me} />
            <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
              <div className="max-w-md">
                <p className="text-6xl" aria-hidden>
                  🔞
                </p>
                <h1 className="mt-4 font-display text-3xl font-bold">
                  18+ is {adult === 'locked' ? 'locked' : 'not set up'}
                </h1>
                <p className="mt-2 text-muted-foreground">
                  {adult === 'locked'
                    ? 'Enter your 18+ PIN to open it. It locks again after an hour or when you switch profiles.'
                    : 'Turn on the 18+ section for this profile and choose a PIN that only you know.'}
                </p>
                <AdultLink
                  state={adult}
                  profileId={me.profile.id}
                  className="mt-6 inline-flex rounded-md bg-white px-5 py-2.5 font-semibold text-black"
                >
                  {adult === 'locked' ? 'Enter PIN' : 'Set it up'}
                </AdultLink>
              </div>
            </main>
          </BrowseShell>
        );
      }
      notFound();
    }
    throw err;
  }

  const q = new URLSearchParams({
    category: slug,
    sort: sp.sort ?? 'popular',
    limit: String(PAGE_SIZE),
    page: sp.page ?? '1',
  });
  if (sp.genre) q.set('genre', sp.genre);
  if (sp.language) q.set('language', sp.language);
  if (sp.kind) q.set('kind', sp.kind);
  if (sp.rating) q.set('ratingMin', sp.rating);
  if (sp.decade === 'old') q.set('yearTo', '1979');
  else if (sp.decade) {
    q.set('yearFrom', sp.decade);
    q.set('yearTo', String(Number(sp.decade) + 9));
  }

  const isSports = slug === 'cricket' || slug === 'sports';
  const isLiveTv = slug === 'live-tv';
  const [sportsList, liveTv] = await Promise.all([
    isSports ? serverApi<{ sports: { id: string; label: string }[] }>('/v1/sports') : null,
    isLiveTv ? serverApi<{ configured: boolean; groups: ChannelGroup[] }>('/v1/live-tv') : null,
  ]);
  const [titles, discover] = await Promise.all([
    serverApi<TitlesData>(`/v1/titles?${q}`),
    serverApi<DiscoverData>(`/v1/discover?category=${encodeURIComponent(slug)}`).catch(() => ({
      items: [],
    })),
  ]);

  const discoverRow = {
    id: `discover-${slug}`,
    title: `Popular ${page.category.name} (discover)`,
    style: 'poster' as const,
    items: discover.items.map((d) => ({
      key: d.inLibrary ? `lib:${d.inLibrary}` : `tmdb:${d.tmdbId}`,
      slug: d.inLibrary,
      tmdbId: d.inLibrary ? null : d.tmdbId,
      kind: d.kind,
      name: d.name,
      year: d.year,
      overview: d.overview,
      genres: d.genres,
      rating: d.rating,
      maturity: null,
      runtimeMinutes: null,
      seasonCount: 0,
      images: d.images,
      trailer: null,
      playable: false,
      inLibrary: Boolean(d.inLibrary),
      quality: null,
    })),
  };
  const [from, to] = page.category.gradient;
  const pageNum = titles.page;
  const link = (n: number) => {
    const next = new URLSearchParams(
      Object.entries(sp).filter((e): e is [string, string] => !!e[1]),
    );
    next.set('page', String(n));
    return `/category/${slug}?${next}`;
  };

  return (
    <BrowseShell lists={lists} autoplay={autoplay}>
      <AppHeader me={me} />
      <main id="main" className="pb-20">
        {page.hero ? (
          <Hero item={page.hero} autoplay={autoplay} compact />
        ) : (
          <section
            className="relative isolate overflow-hidden px-4 pt-28 pb-10 sm:px-8"
            style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
          >
            <div className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-background to-transparent" />
            <span
              aria-hidden
              className="absolute -top-6 right-4 text-[10rem] opacity-25 sm:right-16 sm:text-[14rem]"
            >
              {page.category.icon}
            </span>
            <h1 className="font-display text-4xl font-extrabold text-white drop-shadow sm:text-6xl">
              {page.category.name}
            </h1>
            {page.category.description && (
              <p className="mt-2 max-w-xl text-lg text-white/85">{page.category.description}</p>
            )}
          </section>
        )}

        <div className="relative z-10 space-y-10 pt-4">
          {isSports && sportsList && (
            <SportsHub
              sports={
                slug === 'cricket'
                  ? sportsList.sports.filter((x) => x.id === 'cricket')
                  : sportsList.sports.filter((x) => x.id !== 'cricket')
              }
              initialSport={slug === 'cricket' ? 'cricket' : 'football'}
              isAdmin={me.user.role === 'ADMIN'}
            />
          )}
          {isLiveTv && liveTv && (
            <ChannelGrid
              groups={liveTv.groups}
              configured={liveTv.configured}
              isAdmin={me.user.role === 'ADMIN'}
            />
          )}
          <section aria-labelledby="your-titles">
            <div className="mb-4 flex items-baseline gap-3 px-4 sm:px-8">
              <h2 id="your-titles" className="text-xl font-bold">
                {page.hero ? `${page.category.icon} ${page.category.name}` : 'In your library'}
              </h2>
            </div>
            <Suspense>
              <FilterBar
                genres={page.facets.genres}
                languages={page.facets.languages}
                total={titles.total}
              />
            </Suspense>
            {titles.items.length ? (
              <ul
                data-row
                className="mt-5 grid grid-cols-2 gap-x-2 gap-y-5 px-4 sm:grid-cols-3 sm:gap-x-3 sm:px-8 lg:grid-cols-4 xl:grid-cols-6"
              >
                {titles.items.map((t) => (
                  <li key={t.id}>
                    <TitleCard
                      item={{ ...t, key: `t:${t.id}`, tmdbId: null, inLibrary: true }}
                      fluid
                      autoplayPreviews={autoplay}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 px-4 text-muted-foreground sm:px-8">
                {page.total
                  ? 'Nothing matches these filters.'
                  : `No ${page.category.name.toLowerCase()} in your library yet. Add files to the matching folder in your media library.`}
              </p>
            )}
            {titles.totalPages > 1 && (
              <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3">
                {pageNum > 1 && (
                  <Button asChild variant="secondary">
                    <Link href={link(pageNum - 1)}>Previous</Link>
                  </Button>
                )}
                <span className="text-sm text-muted-foreground">
                  Page {pageNum} of {titles.totalPages}
                </span>
                {pageNum < titles.totalPages && (
                  <Button asChild variant="secondary">
                    <Link href={link(pageNum + 1)}>Next</Link>
                  </Button>
                )}
              </nav>
            )}
          </section>

          {discoverRow.items.length > 0 && <Row row={discoverRow} autoplayPreviews={autoplay} />}
        </div>
      </main>
    </BrowseShell>
  );
}
