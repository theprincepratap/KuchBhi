import { Gift, Monitor, Users } from 'lucide-react';
import { features } from '@/lib/marketing';

const icons = { gift: Gift, users: Users, monitor: Monitor } as const;

export function Features() {
  return (
    <section aria-labelledby="features-h" className="mx-auto max-w-7xl px-4 py-20 sm:px-8">
      <h2 id="features-h" className="text-center font-display text-3xl font-bold sm:text-4xl">
        Free, for <span className="text-brand">everyone</span>
      </h2>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {features.map((f) => {
          const Icon = icons[f.icon];
          return (
            <article key={f.title} className="rounded-2xl border bg-card p-6">
              <span className="grid size-12 place-items-center rounded-xl bg-brand text-white">
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-5 text-xl font-bold">{f.title}</h3>
              <p className="mt-2 text-muted-foreground">{f.body}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
