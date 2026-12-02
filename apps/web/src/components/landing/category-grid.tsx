import Link from 'next/link';
import { previewCategories } from '@/lib/marketing';

export function CategoryGrid() {
  return (
    <section
      id="categories"
      aria-labelledby="cats"
      className="scroll-mt-8 mx-auto max-w-7xl px-4 py-20 sm:px-8"
    >
      <h2 id="cats" className="font-display text-3xl font-bold sm:text-4xl">
        Everything you love, in one place
      </h2>
      <p className="mt-2 text-muted-foreground">Pick a mood. We will handle the rest.</p>
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {previewCategories.map((c) => (
          <li key={c.slug}>
            <Link
              href="/login"
              className="group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl p-4 text-white transition-transform duration-300 hover:scale-[1.03] focus-visible:scale-[1.03]"
              style={{ backgroundImage: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
            >
              <span
                aria-hidden
                className="absolute -right-2 -top-3 text-7xl opacity-30 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110"
              >
                {c.emoji}
              </span>
              <span className="text-lg font-bold drop-shadow">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
