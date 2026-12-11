#!/usr/bin/env bash
# Starts this workspace's local Supabase, then every app's dev server through Turborepo.
# Apps read WEB_PORT / API_PORT / OPS_PORT; web and ops reach the api at NEXT_PUBLIC_API_URL; the api reaches
# Supabase with SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY.
# Set SKIP_SUPABASE=1 to point the api at a Supabase you configured yourself (apps/api/.env.local).
set -euo pipefail

if [ "${SUPERSET_ENV:-}" = "cloud" ]; then
  WEB_PORT=3000
  API_PORT=8787
  OPS_PORT=3100
else
  WEB_PORT="$(node .paradev/port.mjs get web)"
  API_PORT="$(node .paradev/port.mjs get api)"
  OPS_PORT="$(node .paradev/port.mjs get ops)"
fi

export WEB_PORT API_PORT OPS_PORT
export WEB_ORIGIN="http://localhost:$WEB_PORT"
export NEXT_PUBLIC_API_URL="http://localhost:$API_PORT"

if [ "${SKIP_SUPABASE:-0}" != "1" ]; then
  # One local Supabase per worktree, on its own ports (experimental stack, see supabase/config.jsonc).
  # Uses Docker when it is running, otherwise the native runtime. Idempotent.
  echo "Starting local Supabase (first run downloads the services)..."
  pnpm -s supabase start --exclude analytics,realtime,storage,functions,mail --output-format json >/dev/null
  while IFS= read -r line; do
    export "${line//\'/}"
  done < <(pnpm -s supabase status --env --output-format text \
    --override-name API_URL=SUPABASE_URL,PUBLISHABLE_KEY=SUPABASE_PUBLISHABLE_KEY,SECRET_KEY=SUPABASE_SECRET_KEY \
    | grep -E '^SUPABASE_(URL|PUBLISHABLE_KEY|SECRET_KEY)=')
  echo "supabase: $SUPABASE_URL"
fi

echo "web: http://localhost:$WEB_PORT"
echo "api: http://localhost:$API_PORT"
echo "ops: http://localhost:$OPS_PORT"
exec pnpm turbo run dev
