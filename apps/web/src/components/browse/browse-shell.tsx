'use client';

import { type ReactNode, useEffect } from 'react';
import type { Lists } from '@/lib/api-types';
import { useLists } from '@/lib/lists-store';
import { InfoModal } from './info-modal';
import { useRowNavigation } from './use-row-navigation';

/** Client wrapper for every browse page: list state, the info modal, remote navigation. */
export function BrowseShell({
  lists,
  autoplay,
  children,
}: {
  lists: Lists;
  autoplay: boolean;
  children: ReactNode;
}) {
  const hydrate = useLists((s) => s.hydrate);
  useEffect(() => hydrate(lists.myList, lists.ratings), [hydrate, lists]);
  useRowNavigation();
  return (
    <>
      {children}
      <InfoModal autoplay={autoplay} />
    </>
  );
}
