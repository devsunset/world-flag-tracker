#!/usr/bin/env bash
set -euo pipefail
EXEC_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$EXEC_DIR/.." && pwd)"
case "${OSTYPE:-}" in
  msys*|cygwin*|mingw*) cmd.exe /c "$(cygpath -w "$EXEC_DIR/mongodb-start.bat")"; exit $? ;;
esac
if [[ -f "$ROOT/server/.env" ]]; then set -a; source "$ROOT/server/.env"; set +a; fi
if nc -z 127.0.0.1 27017 2>/dev/null; then echo 'MongoDB already listens on 127.0.0.1:27017.'; exit 0; fi
if [[ -z "${MONGOD_CONFIG:-}" ]]; then echo 'Set MONGOD_CONFIG to an authenticated mongod config file.' >&2; exit 1; fi
command -v mongod >/dev/null || { echo 'mongod was not found in PATH.' >&2; exit 1; }
mongod --config "$MONGOD_CONFIG" --fork
echo 'MongoDB started.'
