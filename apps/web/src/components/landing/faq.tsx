import { Plus } from 'lucide-react';
import { faqs } from '@/lib/marketing';

export function Faq() {
  return (
    <section aria-labelledby="faq-h" className="mx-auto max-w-3xl px-4 py-20">
      <h2 id="faq-h" className="text-center font-display text-3xl font-bold sm:text-4xl">
        Frequently asked questions
      </h2>
      <div className="mt-8 space-y-2">
        {faqs.map((f) => (
          <details key={f.q} className="group rounded-xl bg-card open:bg-muted">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              {f.q}
              <Plus
                className="size-5 shrink-0 transition-transform group-open:rotate-45"
                aria-hidden
              />
            </summary>
            <p className="px-5 pb-5 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
