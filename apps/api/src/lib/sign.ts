import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

let fallbackSecret: string | null = null;

/** Secret for signing playback URLs. A random per-process one is used if none is configured. */
export function signingSecret(): string {
  const s = process.env.STREAM_URL_SIGNING_SECRET;
  if (s && s.length >= 16) return s;
  fallbackSecret ??= randomBytes(32).toString('base64url');
  return fallbackSecret;
}

export function sign(value: string, expiresAt: number): string {
  return createHmac('sha256', signingSecret()).update(`${value}\n${expiresAt}`).digest('base64url');
}

export function verifySignature(value: string, expiresAt: number, sig: string): boolean {
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = Buffer.from(sign(value, expiresAt));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
