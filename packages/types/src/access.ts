import type { MaturityRating } from './content';

/**
 * The single source of truth for who may see what. The API applies this to every
 * query (see apps/api/src/db/access.ts); the UI only mirrors it.
 *
 * - Kids profiles: KIDS only. Nothing else, ever.
 * - Regular profiles: everything except ADULT_18_PLUS.
 * - ADULT_18_PLUS needs all three: the account owner was confirmed 18+ by the admin,
 *   the profile has the 18+ section enabled, and the section is unlocked with its PIN
 *   for this session.
 */
export interface ViewerContext {
  isKids: boolean;
  /** Parental control: highest rating this profile may see (default: no cap). */
  maxMaturity?: MaturityRating | null;
  accountAdultConfirmed: boolean;
  profileAdultEnabled: boolean;
  adultUnlocked: boolean;
}

export const ALL_MATURITIES: readonly MaturityRating[] = [
  'KIDS',
  'TEEN',
  'ADULT_GENERAL',
  'ADULT_18_PLUS',
];

export function allowedMaturities(viewer: ViewerContext): MaturityRating[] {
  if (viewer.isKids) return ['KIDS'];
  const base: MaturityRating[] = ['KIDS', 'TEEN', 'ADULT_GENERAL'];
  if (canAccessAdult(viewer)) base.push('ADULT_18_PLUS');
  const cap = viewer.maxMaturity ? ALL_MATURITIES.indexOf(viewer.maxMaturity) : -1;
  return cap >= 0 ? base.filter((m) => ALL_MATURITIES.indexOf(m) <= cap) : base;
}

/** Maturities for recommendation rows: never 18+, even when the section is unlocked. */
export function recommendableMaturities(viewer: ViewerContext): MaturityRating[] {
  return allowedMaturities(viewer).filter((m) => m !== 'ADULT_18_PLUS');
}

export function canAccessAdult(viewer: ViewerContext): boolean {
  return (
    !viewer.isKids &&
    viewer.accountAdultConfirmed &&
    viewer.profileAdultEnabled &&
    viewer.adultUnlocked &&
    (!viewer.maxMaturity || viewer.maxMaturity === 'ADULT_18_PLUS')
  );
}

export function canView(viewer: ViewerContext, maturity: MaturityRating): boolean {
  return allowedMaturities(viewer).includes(maturity);
}
