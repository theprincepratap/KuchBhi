import { Button, Logo } from '@kuchbhi/ui';
import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-8">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">
          Got an invite? Ready to watch kuch bhi?
        </h2>
        <Button asChild variant="brand" size="lg" className="mt-6">
          <Link href="/login">Sign in</Link>
        </Button>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
          <Logo className="text-lg" />
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <Link href="/help" className="hover:text-foreground">
              Help
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/grievance" className="hover:text-foreground">
              Grievance officer
            </Link>
          </nav>
          <p>© {new Date().getFullYear()} KuchBhi</p>
        </div>
      </div>
    </footer>
  );
}
