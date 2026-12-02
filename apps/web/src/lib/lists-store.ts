'use client';

import { create } from 'zustand';
import { api } from './api-client';

/** My List membership and likes for the current profile, shared by every card. */
interface ListsState {
  myList: Set<string>;
  ratings: Record<string, number>;
  hydrate: (myList: string[], ratings: Record<string, number>) => void;
  toggleList: (titleId: string) => Promise<void>;
  rate: (titleId: string, value: -1 | 0 | 1 | 2) => Promise<void>;
}

export const useLists = create<ListsState>((set, get) => ({
  myList: new Set(),
  ratings: {},
  hydrate: (myList, ratings) => set({ myList: new Set(myList), ratings }),
  toggleList: async (id) => {
    const had = get().myList.has(id);
    const next = new Set(get().myList);
    if (had) next.delete(id);
    else next.add(id);
    set({ myList: next });
    try {
      await api(`/my-list/${id}`, { method: had ? 'DELETE' : 'PUT' });
    } catch {
      const rollback = new Set(get().myList);
      if (had) rollback.add(id);
      else rollback.delete(id);
      set({ myList: rollback });
    }
  },
  rate: async (id, value) => {
    const prev = get().ratings[id] ?? 0;
    const current = prev === value ? 0 : value; // tapping the same thumb again clears it
    set({ ratings: { ...get().ratings, [id]: current } });
    try {
      await api(`/ratings/${id}`, { method: 'PUT', body: { value: current } });
    } catch {
      set({ ratings: { ...get().ratings, [id]: prev } });
    }
  },
}));

/** Which title the "More info" modal shows. */
interface InfoState {
  open: { slug?: string | null; tmdbId?: string | null } | null;
  show: (target: { slug?: string | null; tmdbId?: string | null }) => void;
  close: () => void;
}

export const useInfo = create<InfoState>((set) => ({
  open: null,
  show: (target) => set({ open: target }),
  close: () => set({ open: null }),
}));
