# Running KuchBhi for you and your friends

KuchBhi runs on **your own computer** (or a small home server): your videos never leave it, and
friends connect privately over **Tailscale**. Nothing here needs `sudo` except where noted.

> Hosted platforms like Vercel/Railway aren't a fit: the media library is on your disk, and
> streaming it from the cloud would mean uploading your files. Keep it at home.

## 1. What you need

| Thing                | Notes                                                                              |
| -------------------- | ---------------------------------------------------------------------------------- |
| Node.js 24+ and pnpm | `npm i -g pnpm --prefix ~/.local`                                                  |
| ffmpeg               | Static build in `~/.local/bin` works (no sudo); set `FFMPEG_PATH` / `FFPROBE_PATH` |
| MongoDB              | Atlas free cluster (current setup) or a local MongoDB                              |
| Disk                 | Your media folder + ~20 GB for the conversion cache (`TRANSCODE_DIR`)              |
| Keys                 | TMDB read token, OMDb key (optional), cricketdata.org key (optional)               |

## 2. Configure

```bash
cp .env.example .env && chmod 600 .env     # then fill it in
```

The important settings:

| Variable                                                      | Set to                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                                                 | your Atlas connection string                                                                |
| `MEDIA_ROOT`                                                  | e.g. `/Userdisk/prince/Media`                                                               |
| `APP_URL`                                                     | the address friends open, e.g. `https://kuchbhi.your-tailnet.ts.net` (used in invite links) |
| `WEB_ORIGIN`                                                  | same as `APP_URL`                                                                           |
| `COOKIE_SECURE`                                               | `true` when served over HTTPS (Tailscale Serve), else `false`                               |
| `STREAM_URL_SIGNING_SECRET`                                   | a long random string: `openssl rand -base64 32`                                             |
| `TMDB_API_READ_TOKEN`, `TMDB_API_BASE=https://api.tmdb.org/3` | `api.tmdb.org` works on networks that block `themoviedb.org`                                |

## 3. Build, seed, create your admin account

```bash
pnpm install
pnpm build
pnpm --filter @kuchbhi/api db:seed          # categories, genres, sample films
pnpm --filter @kuchbhi/api admin:create     # asks for email + password (hidden)
```

## 4. Run it as a background service

```bash
./deploy/install-services.sh                # systemd *user* services, no sudo
loginctl enable-linger "$USER"              # keep running after logout (may ask for your password)
```

- Status: `systemctl --user status kuchbhi-api kuchbhi-web`
- Logs: `journalctl --user -u kuchbhi-api -f`
- Restart after an update: `git pull && pnpm install && pnpm build && systemctl --user restart kuchbhi-api kuchbhi-web`

Open <http://localhost:3000>. On your home Wi-Fi, others can use `http://<your-pc-ip>:3000`.

## 5. Let friends in from anywhere: Tailscale

Tailscale gives your PC a private address that only people you invite can reach, with HTTPS.

1. Install Tailscale (`curl -fsSL https://tailscale.com/install.sh | sh`; this one needs sudo),
   **or** without sudo: download the static Linux build from tailscale.com/download, then run
   `tailscaled --tun=userspace-networking --socket=$HOME/.tailscale.sock --state=$HOME/.tailscale.state &`
   and use `tailscale --socket=$HOME/.tailscale.sock …` for the commands below.
2. `tailscale up` and sign in.
3. Publish KuchBhi with HTTPS inside your tailnet: `tailscale serve --bg 3000`
   → it prints `https://<pc-name>.<tailnet>.ts.net`.
4. Put that address in `.env` as `APP_URL` and `WEB_ORIGIN`, set `COOKIE_SECURE=true`, restart.
5. Share your machine with each friend from the Tailscale admin console (they install the
   Tailscale app and accept), then send them a KuchBhi **invite link** from Admin → People.

Chromecast: casting works for videos that play directly (MP4/WebM) when the TV and phone are on
the same network as the server; converted streams (MKV/HEVC) play on the device itself.

## 6. Backups

The Atlas free tier has no backups. Use MongoDB Database Tools (download the tarball, no sudo):

```bash
mongodump --uri "$MONGODB_URI" --out ~/kuchbhi-backups/$(date +%F)
```

Your videos are just files in `MEDIA_ROOT`; back them up however you back up other files.

## 7. Troubleshooting

| Problem                                                 | Fix                                                                                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `querySrv ESERVFAIL` / can't reach MongoDB now and then | Some ISP DNS servers fail SRV lookups. In Atlas, choose **Connect → Drivers** and copy the _standard_ (non-`+srv`) connection string, or switch your PC's DNS to 1.1.1.1. |
| Posters missing                                         | Check the TMDB token; Admin → Overview shows provider health.                                                                                                             |
| A file won't play                                       | Admin → Library → check it's not "missing"; MKV/HEVC need ffmpeg (`FFMPEG_PATH`).                                                                                         |
| Wrong title matched                                     | Admin → Library → **Fix match**.                                                                                                                                          |
| Friends can't sign in over Tailscale                    | `APP_URL`/`WEB_ORIGIN` must be the `https://…ts.net` address and `COOKIE_SECURE=true`.                                                                                    |

## 8. Tests

```bash
pnpm test                                   # unit + API tests (DB tests need TEST_MONGODB_URI)
pnpm --filter @kuchbhi/web test:e2e         # end-to-end in Chrome against <db>_e2e
```
