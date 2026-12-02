import { Button, Logo } from '@kuchbhi/ui';
import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
        <Link href="/" aria-label="KuchBhi home">
          <Logo className="text-2xl" />
        </Link>
        <nav className="flex items-center gap-2">
          <Button asChild variant="brand" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
