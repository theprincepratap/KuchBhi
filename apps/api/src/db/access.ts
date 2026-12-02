import { allowedMaturities, recommendableMaturities, type ViewerContext } from '@kuchbhi/types';

/**
 * Mongo filter applied to EVERY catalog, row, search and history query.
 * Never query titles without merging this in.
 */
export function titleAccessFilter(viewer: ViewerContext) {
  return {
    hidden: { $ne: true },
    missing: { $ne: true },
    maturity: { $in: allowedMaturities(viewer) },
  };
}

/** Filter for categories visible to a viewer. */
export function categoryAccessFilter(viewer: ViewerContext) {
  const filter: Record<string, unknown> = { visible: true };
  if (viewer.isKids) filter.kidsSafe = true;
  if (!allowedMaturities(viewer).includes('ADULT_18_PLUS')) filter.requiresAdult = { $ne: true };
  return filter;
}

/**
 * Filter for Continue Watching / history / recommendations. 18+ rows stay out unless
 * the section is unlocked AND the profile opted in to keeping 18+ history.
 */
export function historyAccessFilter(viewer: ViewerContext, adultKeepHistory: boolean) {
  const allowed = allowedMaturities(viewer).filter(
    (m) => m !== 'ADULT_18_PLUS' || adultKeepHistory,
  );
  return { maturity: { $in: allowed } };
}

/** For home rows and "more like this": like titleAccessFilter, but never 18+. */
export function recommendFilter(viewer: ViewerContext) {
  return {
    hidden: { $ne: true },
    missing: { $ne: true },
    maturity: { $in: recommendableMaturities(viewer) },
  };
}
