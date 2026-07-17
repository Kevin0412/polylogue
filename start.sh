#!/usr/bin/env bash
# One-click launcher for Polylogue.
#   ./start.sh          production: install deps if needed, build, serve web UI + API on :8787
#   ./start.sh --dev    development: hot-reload API (:8787) + web dev server (:5173) in one terminal
set -euo pipefail
cd "$(dirname "$0")"

command -v node >/dev/null 2>&1 || { echo "Node.js >= 20 is required (https://nodejs.org)"; exit 1; }

if [ ! -d node_modules ]; then
  echo "[start] installing dependencies…"
  npm install
fi

if [ "${1:-}" = "--dev" ]; then
  # Run the tsx binary directly: npx would sit between us and the launcher
  # without forwarding signals, leaking the dev servers on `kill <pid>`.
  exec node_modules/.bin/tsx tools/dev-all.ts
fi

echo "[start] building server, MCP and web…"
npm run build

# Replace any previous instance so ./start.sh always means "serve the newest build".
if pgrep -f "node apps/server/dist/main.js" >/dev/null 2>&1; then
  echo "[start] stopping previous instance…"
  pkill -f "node apps/server/dist/main.js" || true
  sleep 1
fi

echo "[start] http://localhost:${PORT:-8787}"
exec node apps/server/dist/main.js
