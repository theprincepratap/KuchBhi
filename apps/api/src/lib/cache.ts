import type { Redis } from 'ioredis';

/**
 * Small cache: Redis when available, otherwise an in-process map with TTL and a size cap.
 * `wrap` also serves the last good value when the loader fails ("stale on error"), so a
 * provider outage doesn't blank the UI.
 */
export class Cache {
  private mem = new Map<string, { value: string; expires: number }>();
  private stale = new Map<string, string>();
  private static MAX_ENTRIES = 5_000;

  constructor(private redis: Redis | null = null) {}

  async get<T>(key: string): Promise<T | undefined> {
    let raw: string | null | undefined;
    if (this.redis?.status === 'ready') raw = await this.redis.get(key).catch(() => null);
    else {
      const hit = this.mem.get(key);
      if (hit && hit.expires > Date.now()) raw = hit.value;
      else if (hit) this.mem.delete(key);
    }
    return raw ? (JSON.parse(raw) as T) : undefined;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const raw = JSON.stringify(value);
    this.stale.set(key, raw);
    if (this.stale.size > Cache.MAX_ENTRIES) this.stale.delete(this.stale.keys().next().value!);
    if (this.redis?.status === 'ready') {
      await this.redis.set(key, raw, 'EX', ttlSeconds).catch(() => undefined);
      return;
    }
    this.mem.set(key, { value: raw, expires: Date.now() + ttlSeconds * 1000 });
    if (this.mem.size > Cache.MAX_ENTRIES) this.mem.delete(this.mem.keys().next().value!);
  }

  async wrap<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const hit = await this.get<T>(key);
    if (hit !== undefined) return hit;
    try {
      const value = await load();
      await this.set(key, value, ttlSeconds);
      return value;
    } catch (err) {
      const old = this.stale.get(key);
      if (old) return JSON.parse(old) as T;
      throw err;
    }
  }
}

/** TTLs: live data in seconds, catalog data in hours. */
export const TTL = {
  live: 15,
  trending: 60 * 60 * 3,
  details: 60 * 60 * 24,
  search: 60 * 60 * 6,
  config: 60 * 60 * 24 * 7,
} as const;
