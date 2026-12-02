import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ProfilePicker } from '@/components/profiles/profile-picker';
import { getMe, serverApi } from '@/lib/api-server';
import type { ApiProfile } from '@/lib/api-types';

export const metadata: Metadata = { title: "Who's watching?" };

export default async function ProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ manage?: string }>;
}) {
  const me = await getMe();
  if (!me) redirect('/login');
  const { profiles, max } = await serverApi<{ profiles: ApiProfile[]; max: number }>(
    '/v1/profiles',
  );
  const { manage } = await searchParams;
  return (
    <ProfilePicker
      profiles={profiles}
      max={max}
      currentId={me.profile?.id ?? null}
      onKids={Boolean(me.profile?.isKids)}
      isAdmin={me.user.role === 'ADMIN'}
      initialManage={manage === '1' && !me.profile?.isKids}
    />
  );
}
