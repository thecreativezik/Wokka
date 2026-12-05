#!/usr/bin/env bash
# Starts the Next.js dev server on this workspace's reserved port.
set -euo pipefail
PORT="$(node .paradev/port.mjs get)"
export PORT
echo "Starting dev server at http://localhost:$PORT"
exec npm run dev -- --port "$PORT"
