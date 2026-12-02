import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Onboarding, type OnboardingOptions } from '@/components/onboarding/onboarding';
import { getMe, serverApi } from '@/lib/api-server';

export const metadata: Metadata = { title: 'What do you want to watch?' };

export default async function OnboardingPage() {
  const me = await getMe();
  if (!me) redirect('/login');
  if (!me.profile) redirect('/profiles');
  const options = await serverApi<OnboardingOptions>('/v1/onboarding/options');
  return <Onboarding profile={me.profile} options={options} />;
}
