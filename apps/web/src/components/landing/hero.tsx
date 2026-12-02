'use client';

import { Button } from '@kuchbhi/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { previewCategories } from '@/lib/marketing';

export function Hero() {
  const reduce = useReducedMotion();
  // Two rows of tiles drifting in opposite directions behind the headline.
  const rowA = previewCategories.slice(0, 8);
  const rowB = previewCategories.slice(7);

  return (
    <section className="relative isolate flex min-h-[min(92dvh,860px)] items-center overflow-hidden pt-16">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 flex rotate-[-8deg] scale-125 flex-col justify-center gap-5 opacity-80"
      >
        {[rowA, rowB].map((row, i) => (
          <motion.div
            key={i}
            className="flex gap-5"
            animate={reduce ? undefined : { x: i === 0 ? ['0%', '-25%'] : ['-25%', '0%'] }}
            transition={{ duration: 40, repeat: Infinity, repeatType: 'mirror', ease: 'linear' }}
          >
            {[...row, ...row].map((c, j) => (
              <div
                key={`${c.slug}-${j}`}
                className="flex aspect-video w-64 shrink-0 items-end rounded-xl p-4 text-xl font-bold text-white shadow-2xl"
                style={{ backgroundImage: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
              >
                <span className="mr-2 text-3xl">{c.emoji}</span>
                {c.name}
              </div>
            ))}
          </motion.div>
        ))}
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/70 via-black/45 to-background"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--background)_70%,transparent)_0%,transparent_45%,var(--background)_90%)]"
      />

      <div className="mx-auto max-w-3xl px-4 text-center text-white">
        <motion.p
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 inline-block rounded-full border border-white/15 bg-white/5 px-4 py-1 text-sm backdrop-blur"
        >
          Movies · Serials · Cricket · Anime · and kuch bhi
        </motion.p>
        <motion.h1
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="font-display text-4xl font-extrabold tracking-tight text-balance sm:text-6xl"
        >
          What do you want to <span className="text-brand">watch today?</span>
        </motion.h1>
        <motion.p
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mx-auto mt-5 max-w-xl text-lg text-white/75 text-pretty"
        >
          Blockbusters, daily soaps, live matches and the latest anime, in one place. Free, no
          subscription, no card.
        </motion.p>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <Button asChild variant="brand" size="lg" className="w-full sm:w-auto">
            <Link href="/login">
              Sign in to watch <ChevronRight />
            </Link>
          </Button>
          <Button asChild variant="glass" size="lg" className="w-full sm:w-auto">
            <Link href="#categories">Explore categories</Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
