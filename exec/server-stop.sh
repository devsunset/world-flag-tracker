#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/server-stop.bat")"; exit $? ;;
esac
PID_FILE="$ROOT/.runtime/server.pid"
if [[ ! -f "$PID_FILE" ]]; then echo 'Server is not running (no PID file).'; exit 0; fi
pid="$(cat "$PID_FILE")"
if kill -0 "$pid" 2>/dev/null; then
  args="$(ps -p "$pid" -o args= 2>/dev/null || true)"
  if [[ "$args" != *"$ROOT/server/index.js"* ]]; then echo 'PID does not match the World Flag Tracker server; refusing to stop it.' >&2; exit 1; fi
  kill -TERM "$pid"
  for _ in {1..10}; do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  kill -0 "$pid" 2>/dev/null && kill -KILL "$pid"
fi
rm -f "$PID_FILE"
echo 'Server stopped.'
