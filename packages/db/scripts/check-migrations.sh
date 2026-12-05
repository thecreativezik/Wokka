#!/usr/bin/env bash
# Applies supabase/migrations and supabase/seed.sql to a throwaway local Postgres, then runs
# test/checks.sql. Needs Postgres 17 binaries (initdb, pg_ctl, psql) on PATH; no Docker.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"

for bin in initdb pg_ctl psql; do
  command -v "$bin" >/dev/null || { echo "skip: $bin not found (install Postgres 17 to run this check)"; exit 0; }
done

TMP="$(mktemp -d "${TMPDIR:-/tmp}/wokka-pg.XXXXXX")"
PORT=$((20000 + RANDOM % 10000))
cleanup() { pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

initdb -D "$TMP/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null

PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -f "$HERE/test/supabase-shim.sql"
for f in "$REPO"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
echo "seed: supabase/seed.sql"
"${PSQL[@]}" -f "$REPO/supabase/seed.sql"
echo "checks: test/checks.sql"
"${PSQL[@]}" -f "$HERE/test/checks.sql" 2>&1
