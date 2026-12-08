#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/client-start.bat")"; exit $? ;;
esac
[[ -x "$ROOT/client/node_modules/.bin/vite" ]] || { echo 'Install client dependencies first: npm ci --prefix client' >&2; exit 1; }
mkdir -p "$ROOT/.runtime"
PID_FILE="$ROOT/.runtime/client.pid"
if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then echo 'Client is already running.'; exit 0; fi
node "$ROOT/client/node_modules/vite/bin/vite.js" --host localhost >> "$ROOT/.runtime/client.log" 2>&1 &
echo "$!" > "$PID_FILE"
echo "Client started (PID $(cat "$PID_FILE")); log: .runtime/client.log"
