'use client';

import { useEffect } from 'react';

/**
 * TV-remote / keyboard navigation across rows of cards: ←/→ move within a row (and scroll
 * it), ↑/↓ jump to the nearest card in the row above or below. Only active when a card
 * already has focus, so it never fights with normal page scrolling or inputs.
 */
export function useRowNavigation() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const active = document.activeElement as HTMLElement | null;
      if (!active?.matches('[data-card]')) return;
      const row = active.closest('[data-row]');
      if (!row) return;
      const cards = [...row.querySelectorAll<HTMLElement>('[data-card]')];
      const i = cards.indexOf(active);
      let next: HTMLElement | undefined;
      if (e.key === 'ArrowRight') next = cards[i + 1];
      if (e.key === 'ArrowLeft') next = cards[i - 1];
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')];
        const target = rows[rows.indexOf(row as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)];
        if (target) {
          const x = active.getBoundingClientRect().left;
          next = [...target.querySelectorAll<HTMLElement>('[data-card]')].reduce<
            HTMLElement | undefined
          >((best, c) => {
            const d = Math.abs(c.getBoundingClientRect().left - x);
            return !best || d < Math.abs(best.getBoundingClientRect().left - x) ? c : best;
          }, undefined);
        }
      }
      if (next) {
        e.preventDefault();
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
          next.closest('[data-row]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
