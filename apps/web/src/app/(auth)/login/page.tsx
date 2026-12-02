import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // Only allow same-site relative redirects.
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/profiles';
  return (
    <>
      <h1 className="font-display text-3xl font-bold">Sign in</h1>
      <p className="mt-1 text-muted-foreground">Welcome back. Pick up where you left off.</p>
      <LoginForm next={safeNext} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        KuchBhi is invite-only. Ask the admin for an invite link.
      </p>
    </>
  );
}
