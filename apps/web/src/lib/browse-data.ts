import 'server-only';
import { redirect } from 'next/navigation';
import { getMe, serverApi } from './api-server';
import type { Lists, Me } from './api-types';

/** Shared guard for browse pages: signed in, profile chosen, onboarded. */
export async function requireBrowse(): Promise<{
  me: Me & { profile: NonNullable<Me['profile']> };
  lists: Lists;
  autoplay: boolean;
}> {
  const me = await getMe();
  if (!me) redirect('/login');
  const profile = me.profile;
  if (!profile) redirect('/profiles');
  if (!profile.onboarded) redirect('/onboarding');
  const lists = await serverApi<Lists>('/v1/me/lists');
  return {
    me: { ...me, profile },
    lists,
    autoplay: profile.preferences.autoplayPreviews !== false,
  };
}
