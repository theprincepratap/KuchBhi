import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ProfileForm } from '@/components/profiles/profile-form';
import { getMe } from '@/lib/api-server';

export const metadata: Metadata = { title: 'Add profile' };

export default async function NewProfilePage() {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.profile?.isKids) redirect('/profiles');
  return <ProfileForm user={me.user} />;
}
