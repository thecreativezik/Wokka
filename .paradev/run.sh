#!/usr/bin/env bash
# Starts every app's dev server through Turborepo (apps/api, and apps/web once it exists).
# Apps read WEB_PORT / API_PORT; web reaches the api at NEXT_PUBLIC_API_URL.
set -euo pipefail

if [ "${SUPERSET_ENV:-local}" = "cloud" ]; then
  WEB_PORT=3000
  API_PORT=8787
else
  WEB_PORT="$(node .paradev/port.mjs get web)"
  API_PORT="$(node .paradev/port.mjs get api)"
fi

export WEB_PORT API_PORT
export WEB_ORIGIN="http://localhost:$WEB_PORT"
export NEXT_PUBLIC_API_URL="http://localhost:$API_PORT"

echo "web: http://localhost:$WEB_PORT"
echo "api: http://localhost:$API_PORT"
exec pnpm turbo run dev
