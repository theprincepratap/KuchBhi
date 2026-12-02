import type { Me } from './api-types';

export type AdultState = 'setup' | 'locked' | 'unlocked';

/**
 * Where the current profile stands with the 18+ section, or null when it must not be shown
 * at all (account not confirmed 18+, Kids profile, or a maturity limit). Server-safe.
 */
export function adultState(me: Pick<Me, 'user' | 'profile' | 'adultUnlocked'>): AdultState | null {
  const p = me.profile;
  if (!p || p.isKids || p.maxMaturity || !me.user.adultConfirmed) return null;
  if (!p.adultEnabled) return 'setup';
  return me.adultUnlocked ? 'unlocked' : 'locked';
}
