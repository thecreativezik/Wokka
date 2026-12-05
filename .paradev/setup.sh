#!/usr/bin/env bash
# Prepares a new Paradev workspace: copies untracked local files from the main
# checkout, installs dependencies and reserves a dev-server port.
set -euo pipefail

ROOT="${SUPERSET_ROOT_PATH:-${PARADEV_ROOT_PATH:-}}"

# 1. Copy untracked files (env files, Vercel link) from the main checkout.
if [ -n "$ROOT" ] && [ "$(cd "$ROOT" && pwd -P)" != "$(pwd -P)" ]; then
  shopt -s nullglob dotglob
  for src in "$ROOT"/.env "$ROOT"/.env.*; do
    name="$(basename "$src")"
    case "$name" in .env.example|.env.sample|.env.template) continue ;; esac
    if [ -f "$src" ] && [ ! -e "$name" ]; then
      cp "$src" "$name"
      echo "Copied $name from main checkout"
    fi
  done
  if [ -d "$ROOT/.vercel" ] && [ ! -e .vercel ]; then
    cp -R "$ROOT/.vercel" .vercel
    echo "Copied .vercel from main checkout"
  fi
  shopt -u nullglob dotglob
else
  echo "SUPERSET_ROOT_PATH not set or this is the main checkout; skipping file copy"
fi

if ! ls .env .env.local >/dev/null 2>&1; then
  echo "Note: no .env or .env.local found. The app needs NEXT_PUBLIC_SUPABASE_URL,"
  echo "      NEXT_PUBLIC_SUPABASE_ANON_KEY and RESEND_API_KEY. Add them to the main"
  echo "      checkout's .env.local so future workspaces pick them up."
fi

# 2. Install dependencies from the lockfile.
npm ci --no-audit --no-fund

# 3. Reserve this workspace's dev-server port.
PORT="$(node .paradev/port.mjs get)"
echo "Dev server port for this workspace: $PORT"
