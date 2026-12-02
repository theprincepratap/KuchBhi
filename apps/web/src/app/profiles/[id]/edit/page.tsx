import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ProfileForm } from '@/components/profiles/profile-form';
import { getMe, serverApi } from '@/lib/api-server';
import type { ApiProfile } from '@/lib/api-types';

export const metadata: Metadata = { title: 'Edit profile' };

export default async function EditProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.profile?.isKids) redirect('/profiles');
  const { id } = await params;
  const { profiles } = await serverApi<{ profiles: ApiProfile[] }>('/v1/profiles');
  const profile = profiles.find((p) => p.id === id);
  if (!profile) notFound();
  return <ProfileForm user={me.user} profile={profile} canDelete={profiles.length > 1} />;
}
