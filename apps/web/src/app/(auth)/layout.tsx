import { Logo } from '@kuchbhi/ui';
import Link from 'next/link';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--brand-from)_22%,transparent),transparent_60%)]"
      />
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center px-4 sm:px-8">
        <Link href="/" aria-label="KuchBhi home">
          <Logo className="text-2xl" />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border bg-card/80 p-6 shadow-2xl backdrop-blur sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
