import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Player } from '@/components/player/player';
import type { PlayInfo } from '@/components/player/types';
import { getMe, ServerApiError, serverApi } from '@/lib/api-server';

export const metadata: Metadata = { title: 'Watch' };

export default async function WatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ s?: string; e?: string }>;
}) {
  const me = await getMe();
  if (!me) redirect('/login');
  if (!me.profile) redirect('/profiles');
  const { slug } = await params;
  const { s, e } = await searchParams;
  const qs = new URLSearchParams();
  if (s && e) {
    qs.set('s', s);
    qs.set('e', e);
  }
  let info: PlayInfo;
  try {
    info = await serverApi<PlayInfo>(`/v1/play/${encodeURIComponent(slug)}?${qs}`);
  } catch (err) {
    if (err instanceof ServerApiError && err.status === 404) notFound();
    throw err;
  }
  // key: a new episode remounts the player cleanly.
  return <Player key={`${slug}:${info.episode?.season}:${info.episode?.number}`} initial={info} />;
}
