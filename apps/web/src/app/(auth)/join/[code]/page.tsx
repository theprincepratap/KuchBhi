import { Button } from '@kuchbhi/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata: Metadata = { title: 'Join KuchBhi', robots: { index: false } };

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = await fetch(`${API}/v1/invites/${encodeURIComponent(code)}`, { cache: 'no-store' });
  if (!res.ok) {
    return (
      <div className="text-center">
        <p className="text-5xl">🔗</p>
        <h1 className="mt-4 font-display text-2xl font-bold">This invite doesn&apos;t work</h1>
        <p className="mt-2 text-muted-foreground">
          It may have expired or already been used. Ask for a new link.
        </p>
        <Button asChild variant="secondary" className="mt-6">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }
  const invite = (await res.json()) as { email: string | null };
  return (
    <>
      <h1 className="font-display text-3xl font-bold">You&apos;re invited 🎉</h1>
      <p className="mt-1 text-muted-foreground">
        Create your account to start watching. It&apos;s free.
      </p>
      <RegisterForm code={code} email={invite.email} />
    </>
  );
}
