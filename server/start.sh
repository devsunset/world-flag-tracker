#!/bin/bash
# World Flag Tracker 백엔드 서버 시작 스크립트 (실 운영 모드)
# 서버 폴더에서 실행 시, .env 환경 변수를 로드하고 백엔드(Node.js)를 구동합니다.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# 1. .env 파일 존재 확인 (없으면 경고 후 진행)
if [ ! -f ".env" ]; then
  echo "[경고] .env 파일이 없습니다. .env.sample 을 복사해 설정하세요."
fi

# 2. 외부 접속 허용을 위해 HOST 기본값 설정 (.env에 없으면 0.0.0.0 사용)
export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-4001}"

# 3. HTTPS 사용 여부 기본값 (USE_HTTPS 가 true 면 인증서 경로 필요)
if [ "${USE_HTTPS:-false}" = "true" ]; then
  echo "[알림] HTTPS 모드로 실행합니다. 인증서 파일(SSL_KEY_PATH, SSL_CERT_PATH) 필수."
fi

echo "========================================"
echo " World Flag Tracker API 서버 시작"
echo " - 디렉터리: $SCRIPT_DIR"
echo " - HOST:     $HOST"
echo " - PORT:     $PORT"
echo " - USE_HTTPS: ${USE_HTTPS:-false}"
echo "========================================"

# 4. Node.js 서버 백그라운드 실행 (로그 표준 출력)
LOG_FILE="server.log"
PID_FILE="server.pid"

echo "백그라운드에서 서버를 시작합니다..."
nohup node index.js "$@" > "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"

echo "PID: $(cat "$PID_FILE")"
echo "로그: $LOG_FILE"
echo "중지하려면 ./stop.sh 를 실행하세요."
