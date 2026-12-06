#!/usr/bin/env bash
# Runs src/integration.test.ts against this worktree's local Supabase (starting it if needed).
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm -s supabase start --exclude analytics,realtime,storage,functions,mail --output-format json >/dev/null
while IFS= read -r line; do export "${line//\'/}"; done < <(pnpm -s supabase status --env --output-format text \
  --override-name API_URL=SUPABASE_URL,PUBLISHABLE_KEY=SUPABASE_PUBLISHABLE_KEY,SECRET_KEY=SUPABASE_SECRET_KEY \
  | grep -E '^SUPABASE_(URL|PUBLISHABLE_KEY|SECRET_KEY)=')
exec pnpm -s vitest run src/integration.test.ts
