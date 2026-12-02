/** Public shapes returned by the API. Never return hashes. */
export function publicUser(u: {
  _id: unknown;
  email: string;
  name: string;
  role?: string | null;
  adultConfirmed?: boolean | null;
  accountPinHash?: string | null;
}) {
  return {
    id: String(u._id),
    email: u.email,
    name: u.name,
    role: (u.role ?? 'MEMBER') as 'ADMIN' | 'MEMBER',
    adultConfirmed: Boolean(u.adultConfirmed),
    hasAccountPin: Boolean(u.accountPinHash),
  };
}

export function publicProfile(p: {
  _id: unknown;
  name: string;
  avatar?: string | null;
  isKids?: boolean | null;
  pinHash?: string | null;
  adultEnabled?: boolean | null;
  adultKeepHistory?: boolean | null;
  onboarded?: boolean | null;
  preferences?: unknown;
  maxMaturity?: string | null;
}) {
  return {
    id: String(p._id),
    name: p.name,
    avatar: p.avatar ?? 'avatar-1',
    isKids: Boolean(p.isKids),
    hasPin: Boolean(p.pinHash),
    adultEnabled: Boolean(p.adultEnabled),
    adultKeepHistory: Boolean(p.adultKeepHistory),
    onboarded: Boolean(p.onboarded),
    maxMaturity: (p.maxMaturity ?? null) as
      'KIDS' | 'TEEN' | 'ADULT_GENERAL' | 'ADULT_18_PLUS' | null,
    preferences: p.preferences ?? {},
  };
}
