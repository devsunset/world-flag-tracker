#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/start-all.bat")"; exit $? ;;
esac
[[ -f "$ROOT/server/.env" ]] || { echo 'server/.env is missing; configure it from server/.env.sample first.' >&2; exit 1; }
"$EXEC_DIR/mongodb-start.sh"
"$EXEC_DIR/server-start.sh"
sleep 2
"$EXEC_DIR/client-start.sh"
echo 'World Flag Tracker is starting; client: http://localhost:3000'
