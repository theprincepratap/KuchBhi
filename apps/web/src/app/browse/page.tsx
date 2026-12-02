import type { Metadata } from 'next';
import { AppHeader } from '@/components/browse/app-header';
import { BrowseShell } from '@/components/browse/browse-shell';
import { adultState } from '@/lib/adult';
import { CategoryTiles } from '@/components/browse/category-tiles';
import { Hero } from '@/components/browse/hero';
import { Row } from '@/components/browse/row';
import { serverApi } from '@/lib/api-server';
import type { HomeData } from '@/lib/api-types';
import { requireBrowse } from '@/lib/browse-data';

export const metadata: Metadata = { title: 'Home' };

export default async function BrowsePage() {
  const { me, lists, autoplay } = await requireBrowse();
  const home = await serverApi<HomeData>('/v1/home');
  const profile = me.profile;
  // Favourite categories first.
  const fav = new Set(profile.preferences.categories ?? []);
  const categories = [...home.categories].sort(
    (a, b) => Number(fav.has(b.slug)) - Number(fav.has(a.slug)),
  );
  const adult = adultState(me);
  const adultLocked = adult === 'locked';

  const question = (
    <div className="pb-6">
      <h2 className="mb-3 px-4 font-display text-2xl font-extrabold tracking-tight sm:px-8 sm:text-4xl">
        What do you want to <span className="text-brand">watch today</span>, {profile.name}?
      </h2>
      <CategoryTiles
        layout="row"
        categories={categories}
        adultLocked={adultLocked}
        adultSetupHref={adult === 'setup' ? `/profiles/${profile.id}/edit#adult` : null}
        adultUnlocked={me.adultUnlocked}
      />
    </div>
  );

  return (
    <BrowseShell lists={lists} autoplay={autoplay}>
      <AppHeader me={me} />
      <main id="main" className="pb-20">
        {home.hero ? (
          <Hero item={home.hero} autoplay={autoplay}>
            {question}
          </Hero>
        ) : (
          <div className="pt-24">{question}</div>
        )}
        <div className="relative z-10 mt-6 space-y-8 sm:space-y-10">
          {home.rows.map((row) => (
            <Row key={row.id} row={row} autoplayPreviews={autoplay} />
          ))}
          {home.rows.length === 0 && (
            <p className="px-4 text-muted-foreground sm:px-8">
              Nothing here yet. Add videos to your media folder and they will show up after the next
              scan.
            </p>
          )}
        </div>
      </main>
    </BrowseShell>
  );
}
