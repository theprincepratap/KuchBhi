import { Button, Logo } from '@kuchbhi/ui';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <Logo className="text-3xl" />
        <h1 className="mt-8 font-display text-5xl font-extrabold">Lost your way?</h1>
        <p className="mt-3 text-muted-foreground">
          This page isn&apos;t available. Plenty else is.
        </p>
        <Button asChild variant="brand" className="mt-6">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </main>
  );
}
