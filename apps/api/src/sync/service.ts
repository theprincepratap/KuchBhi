import type { FastifyBaseLogger } from 'fastify';
import type { Env } from '../config/env';
import { scanLibrary, type ScanSummary } from '../library/scanner';
import type { Providers } from '../providers';
import { MyList, Notification, WatchProgress } from '../db/models';
import { searchIndex } from '../search';
import { attachOpenMedia, enrichPending, type EnrichResult } from './enrich';

export interface RunRecord {
  startedAt: string;
  finishedAt: string | null;
  ok: boolean | null;
  scan?: ScanSummary;
  enrich?: EnrichResult;
  archive?: { attached: number; notFound: number };
  error?: string;
  log: string[];
}

/**
 * Background sync without Redis: scan the library, fetch metadata for new titles, attach
 * open-licensed films. Runs at startup and every LIBRARY_SCAN_MINUTES; never overlaps.
 */
export class SyncService {
  private timer: NodeJS.Timeout | null = null;
  private current: Promise<RunRecord> | null = null;
  last: RunRecord | null = null;

  constructor(
    private providers: Providers,
    private env: Env,
    private logger: FastifyBaseLogger,
  ) {}

  get running() {
    return this.current !== null;
  }

  start() {
    setTimeout(() => void this.run().catch(() => undefined), 3_000).unref();
    this.timer = setInterval(
      () => void this.run().catch(() => undefined),
      this.env.LIBRARY_SCAN_MINUTES * 60_000,
    );
    this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Start a run (or join the one in progress). */
  run(): Promise<RunRecord> {
    this.current ??= this.doRun().finally(() => {
      this.current = null;
    });
    return this.current;
  }

  /** "New episodes" for profiles following a series (My List or watching). Never for 18+. */
  private async notifyNewEpisodes(
    list: { titleId: string; name: string; slug: string; added: number; maturity: string }[],
    log: (m: string) => void,
  ) {
    for (const e of list) {
      if (e.maturity === 'ADULT_18_PLUS') continue;
      const [listed, watching] = await Promise.all([
        MyList.distinct('profileId', { titleId: e.titleId }),
        WatchProgress.distinct('profileId', { titleId: e.titleId }),
      ]);
      const profiles = [...new Set([...listed, ...watching].map(String))];
      if (!profiles.length) continue;
      await Notification.insertMany(
        profiles.map((profileId) => ({
          profileId,
          type: 'NEW_EPISODE',
          title: `New episode${e.added > 1 ? 's' : ''}: ${e.name}`,
          body: `${e.added} new episode${e.added > 1 ? 's' : ''} added`,
          link: `/title/${e.slug}`,
        })),
      );
      log(`notified ${profiles.length} profile(s) about ${e.added} new episode(s) of "${e.name}"`);
    }
  }

  private async doRun(): Promise<RunRecord> {
    const rec: RunRecord = {
      startedAt: new Date().toISOString(),
      finishedAt: null,
      ok: null,
      log: [],
    };
    this.last = rec;
    const log = (m: string) => {
      rec.log.push(m);
      if (rec.log.length > 200) rec.log.shift();
      this.logger.info({ sync: true }, m);
    };
    try {
      if (this.providers.library) {
        rec.scan = await scanLibrary(this.providers.library.root, log);
        log(
          `scan: ${rec.scan.added} added, ${rec.scan.updated} updated, ${rec.scan.missing} missing, ${rec.scan.files} files`,
        );
        await this.notifyNewEpisodes(rec.scan.newEpisodes, log);
      }
      rec.enrich = await enrichPending(this.providers, 60, log);
      log(
        `metadata: ${rec.enrich.matched} matched, ${rec.enrich.unmatched} unmatched, ${rec.enrich.failed} failed`,
      );
      rec.archive = await attachOpenMedia(this.providers, log);
      rec.ok = true;
      searchIndex.invalidate();
    } catch (err) {
      rec.ok = false;
      rec.error = (err as Error).message;
      this.logger.error({ err }, 'sync failed');
    } finally {
      rec.finishedAt = new Date().toISOString();
    }
    return rec;
  }
}
