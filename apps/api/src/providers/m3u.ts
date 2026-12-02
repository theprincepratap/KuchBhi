import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { ProviderInfo } from '@kuchbhi/types';
import { type Cache, TTL } from '../lib/cache';
import { http } from '../lib/http';
import { BaseProvider } from './types';

export interface Channel {
  id: string;
  name: string;
  logo: string | null;
  group: string;
  url: string;
  language: string | null;
}

/** Parse an extended M3U playlist (#EXTINF with tvg-* attributes). */
export function parseM3u(text: string): Channel[] {
  const out: Channel[] = [];
  let pending: { name: string; attrs: Record<string, string> } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      for (const m of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1]!.toLowerCase()] = m[2]!;
      const name = line.slice(line.lastIndexOf(',') + 1).trim();
      pending = { name, attrs };
    } else if (!line.startsWith('#') && pending) {
      if (/^https?:\/\//i.test(line)) {
        out.push({
          id: createHash('sha1').update(line).digest('hex').slice(0, 16),
          name: pending.attrs['tvg-name'] || pending.name || 'Channel',
          logo: pending.attrs['tvg-logo'] || null,
          group: pending.attrs['group-title'] || 'Channels',
          url: line,
          language: pending.attrs['tvg-language'] || null,
        });
      }
      pending = null;
    }
  }
  return out;
}

/**
 * Live TV from an M3U playlist you provide (LIVE_TV_M3U: URL or file path). Only add
 * channels you're allowed to watch, e.g. free-to-air broadcasters' official streams.
 */
export class M3uProvider extends BaseProvider {
  readonly info: ProviderInfo = {
    id: 'live-tv',
    name: 'Live TV playlist',
    license: 'LICENSED',
    licenseNotes:
      'Channels from your own M3U playlist; you are responsible for having the right to watch them.',
    capabilities: ['stream', 'live'],
    enabled: true,
  };

  constructor(
    private source: string,
    private cache: Cache,
  ) {
    super();
  }

  async channels(): Promise<Channel[]> {
    return this.cache.wrap(`m3u:${this.source}`, TTL.trending, async () => {
      const text = /^https?:\/\//i.test(this.source)
        ? await (await http(this.source, { timeoutMs: 20_000 })).text()
        : await readFile(this.source, 'utf8');
      return parseM3u(text);
    });
  }
}
