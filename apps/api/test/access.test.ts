import { allowedMaturities, canAccessAdult, type ViewerContext } from '@kuchbhi/types';
import { describe, expect, it } from 'vitest';
import { categoryAccessFilter, historyAccessFilter, titleAccessFilter } from '../src/db/access';

const adult: ViewerContext = {
  isKids: false,
  accountAdultConfirmed: true,
  profileAdultEnabled: true,
  adultUnlocked: true,
};
const regular: ViewerContext = { ...adult, adultUnlocked: false };
const kids: ViewerContext = { ...adult, isKids: true };

describe('content access', () => {
  it('kids see only KIDS, even if every adult flag is set', () => {
    expect(allowedMaturities(kids)).toEqual(['KIDS']);
    expect(canAccessAdult(kids)).toBe(false);
    expect(categoryAccessFilter(kids)).toMatchObject({
      kidsSafe: true,
      requiresAdult: { $ne: true },
    });
  });

  it('18+ needs confirmed account, enabled profile and unlocked PIN', () => {
    expect(canAccessAdult(adult)).toBe(true);
    expect(canAccessAdult({ ...adult, accountAdultConfirmed: false })).toBe(false);
    expect(canAccessAdult({ ...adult, profileAdultEnabled: false })).toBe(false);
    expect(canAccessAdult(regular)).toBe(false);
  });

  it('locked profiles never get ADULT_18_PLUS titles or the 18+ category', () => {
    expect(titleAccessFilter(regular).maturity.$in).not.toContain('ADULT_18_PLUS');
    expect(categoryAccessFilter(regular)).toMatchObject({ requiresAdult: { $ne: true } });
    expect(titleAccessFilter(adult).maturity.$in).toContain('ADULT_18_PLUS');
    expect(categoryAccessFilter(adult)).not.toHaveProperty('requiresAdult');
  });

  it('18+ stays out of history unless the profile opts in', () => {
    expect(historyAccessFilter(adult, false).maturity.$in).not.toContain('ADULT_18_PLUS');
    expect(historyAccessFilter(adult, true).maturity.$in).toContain('ADULT_18_PLUS');
  });
});

describe('parental controls', () => {
  const capped: ViewerContext = { ...adult, maxMaturity: 'TEEN' };
  it('a TEEN cap hides ADULT_GENERAL and 18+ even when unlocked', () => {
    expect(allowedMaturities(capped)).toEqual(['KIDS', 'TEEN']);
    expect(canAccessAdult(capped)).toBe(false);
  });
  it('recommendations never include 18+', async () => {
    const { recommendFilter } = await import('../src/db/access');
    expect(recommendFilter(adult).maturity.$in).not.toContain('ADULT_18_PLUS');
  });
});
