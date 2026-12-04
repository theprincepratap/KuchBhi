import type { Env } from '../config/env';
import type { Cache } from '../lib/cache';
import { AniListProvider } from './anilist';
import { CricketDataProvider } from './cricketdata';
import { InternetArchiveProvider } from './internet-archive';
import { LocalLibraryProvider } from './local-library';
import { M3uProvider } from './m3u';
import { OmdbProvider } from './omdb';
import { PeachifyProvider } from './peachify';
import { ProviderRegistry } from './registry';
import { TheSportsDbProvider } from './thesportsdb';
import { TmdbProvider } from './tmdb';

export interface Providers {
  registry: ProviderRegistry;
  tmdb: TmdbProvider | null;
  peachify: PeachifyProvider;
  omdb: OmdbProvider | null;
  anilist: AniListProvider;
  archive: InternetArchiveProvider;
  library: LocalLibraryProvider | null;
  sportsdb: TheSportsDbProvider;
  cricket: CricketDataProvider | null;
  liveTv: M3uProvider | null;
}

/** Build every provider that has what it needs (keys, folders). Missing config = disabled. */
export function createProviders(env: Env, cache: Cache): Providers {
  const registry = new ProviderRegistry();
  const tmdb = env.TMDB_API_READ_TOKEN
    ? new TmdbProvider(env.TMDB_API_READ_TOKEN, cache, env.TMDB_API_BASE)
    : null;
  const peachify = new PeachifyProvider(env.PEACHIFY_LICENSE_STATUS);
  const omdb = env.OMDB_API_KEY ? new OmdbProvider(env.OMDB_API_KEY, cache) : null;
  const anilist = new AniListProvider(cache);
  const archive = new InternetArchiveProvider(cache);
  const library = env.MEDIA_ROOT ? new LocalLibraryProvider(env.MEDIA_ROOT, env.APP_URL) : null;
  const sportsdb = new TheSportsDbProvider(env.SPORTSDB_API_KEY, cache);
  const cricket = env.CRICKET_API_KEY ? new CricketDataProvider(env.CRICKET_API_KEY, cache) : null;
  const liveTv = env.LIVE_TV_M3U ? new M3uProvider(env.LIVE_TV_M3U, cache) : null;
  for (const p of [tmdb, peachify, omdb, anilist, archive, library, sportsdb, cricket, liveTv])
    if (p) registry.register(p);
  return { registry, tmdb, peachify, omdb, anilist, archive, library, sportsdb, cricket, liveTv };
}
