import { Tv } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export interface ChannelGroup {
  name: string;
  channels: { id: string; name: string; logo: string | null; language: string | null }[];
}

export function ChannelGrid({
  groups,
  configured,
  isAdmin,
}: {
  groups: ChannelGroup[];
  configured: boolean;
  isAdmin: boolean;
}) {
  if (!configured) {
    return (
      <p className="mx-4 rounded-lg bg-muted p-4 text-muted-foreground sm:mx-8">
        No Live TV playlist yet.{' '}
        {isAdmin ? (
          <>
            Add channels you&apos;re allowed to watch as an M3U playlist and set{' '}
            <code className="font-mono">LIVE_TV_M3U</code> in .env (a URL or file path).
          </>
        ) : (
          'Ask the admin to add one.'
        )}
      </p>
    );
  }
  return (
    <div className="space-y-8 px-4 sm:px-8">
      {groups.map((g) => (
        <section key={g.name} aria-labelledby={`grp-${g.name}`}>
          <h2 id={`grp-${g.name}`} className="mb-3 text-lg font-bold">
            {g.name}
          </h2>
          <ul data-row className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {g.channels.map((c) => (
              <li key={c.id}>
                <Link
                  data-card
                  href={`/live-tv/${c.id}`}
                  className="group flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-center transition-colors hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-white focus-visible:outline-none"
                >
                  <span className="relative h-10 w-24">
                    {c.logo ? (
                      <Image
                        src={c.logo}
                        alt=""
                        fill
                        sizes="6rem"
                        className="object-contain"
                        unoptimized
                      />
                    ) : (
                      <Tv className="mx-auto size-9 text-muted-foreground" />
                    )}
                  </span>
                  <span className="line-clamp-1 text-sm font-medium">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
