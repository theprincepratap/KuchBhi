'use client';

import { Button, cn, Logo } from '@kuchbhi/ui';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import type { ApiProfile } from '@/lib/api-types';

export interface OnboardingOptions {
  categories: { slug: string; name: string; icon: string; gradient: [string, string] }[];
  languages: { code: string; name: string; nativeName: string; indian: boolean }[];
  genres: { slug: string; name: string }[];
}

const STEPS = ['categories', 'languages', 'genres'] as const;

export function Onboarding({
  profile,
  options,
}: {
  profile: ApiProfile;
  options: OnboardingOptions;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState({
    categories: new Set(profile.preferences.categories ?? []),
    languages: new Set(
      profile.preferences.languages?.length ? profile.preferences.languages : ['hi', 'en'],
    ),
    genres: new Set(profile.preferences.genres ?? []),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = STEPS[step]!;
  const toggle = (k: keyof typeof picked, v: string) =>
    setPicked((prev) => {
      const next = new Set(prev[k]);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return { ...prev, [k]: next };
    });

  async function finish() {
    setBusy(true);
    try {
      await api(`/profiles/${profile.id}/preferences`, {
        method: 'PUT',
        body: {
          categories: [...picked.categories],
          languages: [...picked.languages],
          genres: [...picked.genres],
        },
      });
      router.replace('/browse');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const heading = {
    categories: {
      title: `What do you want to watch, ${profile.name}?`,
      sub: 'Pick as many as you like. You can change this later.',
    },
    languages: { title: 'Which languages do you watch in?', sub: 'We will put these first.' },
    genres: {
      title: 'Any favourite genres?',
      sub: 'Optional. It helps us pick better rows for you.',
    },
  }[key];

  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4 pt-6 pb-28 sm:px-8">
      <div className="flex items-center justify-between">
        <Logo className="text-xl" />
        <ol className="flex gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className={cn('h-1.5 w-10 rounded-full', i <= step ? 'bg-brand' : 'bg-muted')}
            >
              <span className="sr-only">
                Step {i + 1} {i === step ? '(current)' : ''}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <AnimatePresence mode="wait">
        <motion.section
          key={key}
          initial={reduce ? false : { opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: -30 }}
          transition={{ duration: 0.25 }}
          className="mt-10"
        >
          <h1 className="font-display text-3xl font-bold text-balance sm:text-5xl">
            {heading.title}
          </h1>
          <p className="mt-2 text-muted-foreground">{heading.sub}</p>

          {key === 'categories' && (
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {options.categories.map((c) => {
                const on = picked.categories.has(c.slug);
                return (
                  <li key={c.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle('categories', c.slug)}
                      className={cn(
                        'relative flex aspect-[4/3] w-full flex-col justify-end overflow-hidden rounded-xl p-4 text-left text-white transition-all',
                        on
                          ? 'ring-3 ring-white'
                          : 'opacity-75 hover:opacity-100 focus-visible:opacity-100',
                      )}
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${c.gradient[0]}, ${c.gradient[1]})`,
                      }}
                    >
                      <span aria-hidden className="absolute -top-2 -right-1 text-6xl opacity-40">
                        {c.icon}
                      </span>
                      {on && (
                        <span className="absolute top-3 left-3 grid size-7 place-items-center rounded-full bg-white text-black">
                          <Check className="size-4" />
                        </span>
                      )}
                      <span className="text-lg font-bold drop-shadow">{c.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {key === 'languages' && (
            <Chips
              items={options.languages.map((l) => ({
                id: l.code,
                label: l.name,
                sub: l.nativeName !== l.name ? l.nativeName : undefined,
              }))}
              picked={picked.languages}
              onToggle={(v) => toggle('languages', v)}
            />
          )}
          {key === 'genres' && (
            <Chips
              items={options.genres.map((g) => ({ id: g.slug, label: g.name }))}
              picked={picked.genres}
              onToggle={(v) => toggle('genres', v)}
            />
          )}
        </motion.section>
      </AnimatePresence>

      <div className="fixed inset-x-0 bottom-0 border-t bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Button
            variant="ghost"
            onClick={() => setStep((s) => s - 1)}
            disabled={step === 0 || busy}
          >
            <ChevronLeft /> Back
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            {key === 'genres' && (
              <Button variant="ghost" onClick={finish} disabled={busy}>
                Skip
              </Button>
            )}
            <Button
              variant="brand"
              size="lg"
              disabled={
                busy ||
                (key === 'categories' && picked.categories.size === 0) ||
                (key === 'languages' && picked.languages.size === 0)
              }
              onClick={() => (step < STEPS.length - 1 ? setStep((s) => s + 1) : finish())}
            >
              {busy && <Loader2 className="animate-spin" />}
              {step < STEPS.length - 1 ? 'Next' : 'Start watching'}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}

function Chips({
  items,
  picked,
  onToggle,
}: {
  items: { id: string; label: string; sub?: string }[];
  picked: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="mt-8 flex flex-wrap gap-3">
      {items.map((i) => {
        const on = picked.has(i.id);
        return (
          <li key={i.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(i.id)}
              className={cn(
                'flex items-center gap-2 rounded-full border px-4 py-2.5 text-base transition-colors',
                on ? 'border-transparent bg-white text-black' : 'hover:border-foreground/50',
              )}
            >
              {on && <Check className="size-4" />}
              {i.label}
              {i.sub && (
                <span className={cn('text-sm', on ? 'text-black/60' : 'text-muted-foreground')}>
                  {i.sub}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
