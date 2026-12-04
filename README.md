# KuchBhi: Watch Anything

A free, Netflix-style streaming platform for movies, TV serials, web series, live cricket and sports, anime, and more.

## Repository layout

```
apps/
  web/        Next.js 16 (App Router, RSC, Tailwind v4): the user-facing site and PWA
  api/        Fastify 5 API: providers, auth, playback, jobs
packages/
  ui/         Shared components (shadcn/ui style) and the Tailwind theme/brand tokens
  types/      Shared TypeScript types + Zod schemas (Title, Episode, LiveEvent, Category, Provider)
  config/     Shared tsconfig and ESLint presets
```

Turborepo runs tasks across the workspace; pnpm manages dependencies.

## Prerequisites

- Node.js 24+ (`.nvmrc`)
- pnpm 12 (`npm i -g pnpm`)
- Docker + Docker Compose (optional: MongoDB and Redis; or use MongoDB Atlas)

## Getting started

```bash
cp .env.example .env          # fill in the keys you have
pnpm install
pnpm services:up              # mongo:27017, redis:6379 (optional; or use MongoDB Atlas)
pnpm --filter @kuchbhi/api db:seed       # indexes, categories, genres, languages, sample titles
pnpm --filter @kuchbhi/api admin:create   # your admin account (asks for the password in the terminal)
pnpm dev                      # web on :3000, api on :4000
```

Without Docker, the API still runs with `DISABLE_REDIS=true` (no cache, in-memory rate limiting).

To run the whole stack in containers:

```bash
docker compose --profile app up --build
```

## Running it for friends

See **[docs/DEPLOY.md](docs/DEPLOY.md)**: background services without sudo, Tailscale for private
access from anywhere, backups and troubleshooting.

## Scripts

| Command          | What it does                        |
| ---------------- | ----------------------------------- |
| `pnpm dev`       | Run web and api in watch mode       |
| `pnpm build`     | Production build of every package   |
| `pnpm lint`      | ESLint across the workspace         |
| `pnpm typecheck` | `tsc --noEmit` across the workspace |
| `pnpm test`      | Vitest suites                       |
| `pnpm format`    | Prettier                            |

## Accounts and safety rules

- **Invite-only.** The admin creates single-use invite links (7 days) at `/admin`. Only a hash of each code is stored.
- **Passwords and PINs** are hashed with scrypt. Sessions are random tokens, stored hashed, in an httpOnly cookie.
- **CSRF:** every state-changing request needs the `x-kb-csrf: 1` header, which other sites can't send.
- **Rate limits** on login, invites and PINs are counted per session, so one person can't lock out others.
- **Kids profiles** see only kids-rated content, can't manage profiles or settings, and leaving one needs the account PIN.
- **18+** needs all three: the admin confirmed the account as 18+, the profile has the section switched on
  (with its own PIN), and the PIN was entered this session. It locks again after an hour or on profile switch,
  and stays out of history unless the profile opts in. The API enforces all of this on every query.

## Health checks

- `GET :4000/health`: API liveness
- `GET :4000/health/ready`: API readiness (MongoDB, Redis)
- `GET :3000/api/health`: web liveness

## Media library

Put your own files in `MEDIA_ROOT` (see `Media/README.txt` for naming). Each top-level folder maps to a
category (`movies/`, `web-series/`, `anime/`, `kids/`, `adult/`…). The API scans every
`LIBRARY_SCAN_MINUTES` (default 30) or when the admin presses "Scan now", then matches titles:

- **TMDB** for posters, backdrops, cast, trailers, episodes and age certificates (via `api.tmdb.org`,
  which works on networks that DNS-block `themoviedb.org`)
- **AniList** first for anything in `anime/`
- **OMDb** for IMDb / Rotten Tomatoes / Metacritic ratings
- **Internet Archive** gives the sample public-domain and Creative Commons films a playable copy
  (only items with an explicit public-domain or CC license)

Maturity: `kids/` makes a title KIDS and `adult/` makes it 18+; everything else takes the certificate
(never KIDS or 18+ automatically). Files in `adult/` are never sent to any outside service.
TMDB discover rows exclude erotic keywords that TMDB's `include_adult=false` misses.
Movie titles with a TMDB ID can use Peachify embeds when `PEACHIFY_LICENSE_STATUS` is set to
`LICENSED` or `OWNED`. It defaults to `PENDING`, which keeps the provider disabled until the
operator confirms the required rights.

## Content providers and licensing

Every provider adapter in `apps/api/src/providers/` declares a license status:

| Status          | Meaning                                           | May stream? |
| --------------- | ------------------------------------------------- | ----------- |
| `OWNED`         | Content we own or uploaded                        | Yes         |
| `LICENSED`      | Signed distribution agreement                     | Yes         |
| `PUBLIC_DOMAIN` | Public-domain works                               | Yes         |
| `METADATA_ONLY` | Catalog data/artwork only (TMDB, AniList, Kitsu…) | No          |
| `PENDING`       | Agreement in progress                             | Disabled    |

`ProviderRegistry` enforces this at startup. A provider that claims streaming without an
`OWNED`/`LICENSED`/`PUBLIC_DOMAIN`/`OPEN_LICENSE` license is rejected, and `PENDING` providers are never loaded.
Scrapers of third-party streaming sites are not accepted.

## Roadmap

1. ✅ Monorepo, configs, Docker, `.env.example`, CI, landing page
2. ✅ MongoDB models (Mongoose), indexes, seed data
3. ✅ Invite-only sign-in, profiles with PINs, Kids exit lock, 18+ switch, onboarding
4. ✅ Providers: media-library scanner, TMDB, OMDb, AniList, Internet Archive; background sync
5. ✅ Home (hero trailer, "What do you want to watch today?", rows, hover cards, info modal), category pages with filters, My List, TV-remote navigation
6. ✅ Title page, player (direct play + on-the-fly HLS, quality/audio/subtitles, Skip Intro, Next Episode, resume, PiP, cast), Continue Watching
7. ✅ Typo-tolerant search with suggestions, voice, recent searches (in-memory index instead of Meilisearch)
8. ✅ Cricket & sports (TheSportsDB, optional CricketData scorecards), Live TV from your M3U
9. ✅ Kids mode, parental controls (maturity caps), 18+ kept out of recommendations, reports
10. ✅ Admin dashboard: stats, library, fix matches, reports, categories, people, audit log; notifications
11. ✅ End-to-end tests, PWA (installable + offline page), setup guide: [docs/DEPLOY.md](docs/DEPLOY.md)

KuchBhi is free: there are no subscriptions, plans or payments.
