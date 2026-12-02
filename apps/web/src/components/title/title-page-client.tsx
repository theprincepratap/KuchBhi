'use client';

import { useRouter } from 'next/navigation';
import { type Loaded, TitleDetailView } from './title-detail-view';

export function TitlePageClient({ data, autoplay }: { data: Loaded; autoplay: boolean }) {
  const router = useRouter();
  return (
    <TitleDetailView
      data={data}
      autoplay={autoplay}
      onSimilar={(slug) => router.push(`/title/${slug}`)}
    />
  );
}
