#!/usr/bin/env bash
# Prepares a workspace: copies untracked env files from the main checkout into
# the root, apps/api and apps/web, then reserves this workspace's port pair.
# Safe to run more than once.
set -euo pipefail

ROOT="${SUPERSET_ROOT_PATH:-${PARADEV_ROOT_PATH:-}}"

if [ -n "$ROOT" ] && [ "$(cd "$ROOT" && pwd -P)" != "$(pwd -P)" ]; then
  shopt -s nullglob dotglob
  for dir in . apps/api apps/web; do
    [ -d "$ROOT/$dir" ] || continue
    mkdir -p "$dir"
    for src in "$ROOT/$dir"/.env "$ROOT/$dir"/.env.*; do
      name="$(basename "$src")"
      case "$name" in .env.example|.env.sample|.env.template) continue ;; esac
      if [ -f "$src" ] && [ ! -e "$dir/$name" ]; then
        cp "$src" "$dir/$name"
        echo "Copied $dir/$name from main checkout"
      fi
    done
  done
  if [ -d "$ROOT/.vercel" ] && [ ! -e .vercel ]; then
    cp -R "$ROOT/.vercel" .vercel
    echo "Copied .vercel from main checkout"
  fi
  shopt -u nullglob dotglob
else
  echo "No main checkout path set, or this is the main checkout; skipping env copy"
fi

# Dependencies normally come from [install]; this covers a setup re-run after a lockfile change.
[ -d node_modules ] || pnpm install --frozen-lockfile

# Anything but "cloud" is a local workspace (SUPERSET_ENV is not always "local" there).
if [ "${SUPERSET_ENV:-}" != "cloud" ]; then
  echo "Ports for this workspace: web $(node .paradev/port.mjs get web), api $(node .paradev/port.mjs get api), ops $(node .paradev/port.mjs get ops)"
fi
