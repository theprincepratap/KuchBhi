#!/usr/bin/env bash
# Install KuchBhi as systemd *user* services (no sudo). Run from the repo root after `pnpm build`.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
rel="${repo#"$HOME"/}"
dest="$HOME/.config/systemd/user"
mkdir -p "$dest"
for unit in kuchbhi-api kuchbhi-web; do
  if [[ "$repo" == "$HOME"/* ]]; then
    sed "s|%h/KUCHBHI_DIR|%h/$rel|" "$repo/deploy/systemd/$unit.service" > "$dest/$unit.service"
  else
    sed "s|%h/KUCHBHI_DIR|$repo|" "$repo/deploy/systemd/$unit.service" > "$dest/$unit.service"
  fi
done
systemctl --user daemon-reload
systemctl --user enable --now kuchbhi-api kuchbhi-web
echo "Started. Logs: journalctl --user -u kuchbhi-api -f"
echo "To keep running after you log out: loginctl enable-linger \"$USER\""
