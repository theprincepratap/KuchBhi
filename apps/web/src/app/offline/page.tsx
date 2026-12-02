import { Logo } from '@kuchbhi/ui';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Offline' };
export const dynamic = 'force-static';

export default function OfflinePage() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <Logo className="text-3xl" />
        <h1 className="mt-8 font-display text-4xl font-bold">You&apos;re offline</h1>
        <p className="mt-3 max-w-sm text-muted-foreground">
          KuchBhi can&apos;t reach its server. Check your internet or Tailscale connection, then try
          again.
        </p>
        <a
          href="/browse"
          className="mt-6 inline-block rounded-md bg-white px-5 py-2.5 font-semibold text-black"
        >
          Try again
        </a>
      </div>
    </main>
  );
}
