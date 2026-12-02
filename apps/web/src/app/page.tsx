import { CategoryGrid } from '@/components/landing/category-grid';
import { Faq } from '@/components/landing/faq';
import { Features } from '@/components/landing/features';
import { Hero } from '@/components/landing/hero';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <CategoryGrid />
        <Features />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
