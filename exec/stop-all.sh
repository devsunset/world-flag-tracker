#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/stop-all.bat")"; exit $? ;;
esac
"$EXEC_DIR/client-stop.sh"
"$EXEC_DIR/server-stop.sh"
"$EXEC_DIR/mongodb-stop.sh"
echo 'World Flag Tracker services stopped.'
