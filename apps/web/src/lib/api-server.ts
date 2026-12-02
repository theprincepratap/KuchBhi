import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Me } from './api-types';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export class ServerApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Fetch the API from a Server Component, forwarding the user's session cookie. */
export async function serverApi<T>(path: string): Promise<T> {
  const jar = await cookies();
  const session = jar.get('kb_session')?.value;
  const res = await fetch(`${API}${path}`, {
    headers: session ? { cookie: `kb_session=${session}` } : {},
    cache: 'no-store',
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ServerApiError(res.status, body?.message ?? res.statusText);
  return body as T;
}

/** The signed-in user, profile and 18+ state; null when signed out. Cached per request. */
export const getMe = cache(async (): Promise<Me | null> => {
  try {
    return await serverApi<Me>('/v1/auth/me');
  } catch (err) {
    if (err instanceof ServerApiError && err.status === 401) return null;
    throw err;
  }
});
