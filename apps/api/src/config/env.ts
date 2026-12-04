import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().default('0.0.0.0'),
  API_PORT: z.coerce.number().int().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/kuchbhi'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  RATE_LIMIT_MAX: z.coerce.number().int().default(300),
  /** Skip connecting to Redis (tests, or running the API without docker services). */
  DISABLE_REDIS: bool,
  /** Skip connecting to MongoDB (unit tests). */
  DISABLE_DB: bool,
  /** Send cookies only over HTTPS. Turn on when served over HTTPS (e.g. Tailscale certs). */
  COOKIE_SECURE: bool,
  /** Public URL of the web app, used in invite links. */
  APP_URL: z.string().default('http://localhost:3000'),

  // ---- Content providers (Step 4). Each is optional; a provider without its key stays disabled.
  /** Your media folder. Top-level sub-folders map to categories (movies/, anime/, kids/, adult/…). */
  MEDIA_ROOT: z.string().optional(),
  LIBRARY_SCAN_MINUTES: z.coerce.number().int().min(5).default(30),
  /** Don't run background sync (tests). */
  DISABLE_JOBS: bool,
  STREAM_URL_SIGNING_SECRET: z.string().optional(),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  /** Where on-the-fly HLS conversions are cached (max ~20 GB, cleaned automatically). */
  TRANSCODE_DIR: z.string().default(`${process.env.HOME ?? '/tmp'}/.cache/kuchbhi/transcode`),
  FFPROBE_PATH: z.string().default('ffprobe'),
  TMDB_API_READ_TOKEN: z.string().optional(),
  TMDB_API_KEY: z.string().optional(),
  TMDB_API_BASE: z.string().default('https://api.tmdb.org/3'),
  PEACHIFY_LICENSE_STATUS: z.enum(['OWNED', 'LICENSED', 'PENDING']).default('PENDING'),
  OMDB_API_KEY: z.string().optional(),
  MUX_TOKEN_ID: z.string().optional(),
  MUX_TOKEN_SECRET: z.string().optional(),
  CRICKET_API_KEY: z.string().optional(),
  /** TheSportsDB key; "123" is their free public key. */
  SPORTSDB_API_KEY: z.string().default('123'),
  /** Live TV: an M3U playlist URL or file path with channels you may watch. */
  LIVE_TV_M3U: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    console.error('Invalid environment:', z.prettifyError(parsed.error));
    process.exit(1);
  }
  const env = parsed.data;
  // MONGODB_DB_SUFFIX=_e2e points the app at "<db>_e2e" (used by the end-to-end tests).
  const suffix = source.MONGODB_DB_SUFFIX;
  if (suffix) env.MONGODB_URI = withDbSuffix(env.MONGODB_URI, suffix);
  return env;
}

export function withDbSuffix(uri: string, suffix: string): string {
  const u = new URL(uri);
  const db = u.pathname.replace(/^\//, '') || 'kuchbhi';
  u.pathname = `/${db.endsWith(suffix) ? db : db + suffix}`;
  return u.toString();
}
