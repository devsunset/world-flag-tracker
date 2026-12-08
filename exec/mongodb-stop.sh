#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/mongodb-stop.bat")"; exit $? ;;
esac
if [[ -f "$ROOT/server/.env" ]]; then set -a; source "$ROOT/server/.env"; set +a; fi
node "$ROOT/server/stop-mongodb.js"
