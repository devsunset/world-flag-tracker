#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/server-start.bat")"; exit $? ;;
esac
[[ -f "$ROOT/server/.env" ]] || { echo 'server/.env is missing; configure it from server/.env.sample first.' >&2; exit 1; }
mkdir -p "$ROOT/.runtime"
PID_FILE="$ROOT/.runtime/server.pid"
if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then echo 'Server is already running.'; exit 0; fi
node "$ROOT/server/index.js" >> "$ROOT/.runtime/server.log" 2>&1 &
echo "$!" > "$PID_FILE"
echo "Server started (PID $(cat "$PID_FILE")); log: .runtime/server.log"
