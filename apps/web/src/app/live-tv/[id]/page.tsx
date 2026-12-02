import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Player } from '@/components/player/player';
import type { PlayInfo } from '@/components/player/types';
import { getMe, ServerApiError, serverApi } from '@/lib/api-server';

export const metadata: Metadata = { title: 'Live TV' };

export default async function LiveChannelPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) redirect('/login');
  if (!me.profile) redirect('/profiles');
  const { id } = await params;
  let info: PlayInfo;
  try {
    info = await serverApi<PlayInfo>(`/v1/live-tv/${encodeURIComponent(id)}/play`);
  } catch (err) {
    if (err instanceof ServerApiError && err.status === 404) notFound();
    throw err;
  }
  return <Player initial={info} />;
}
