#!/bin/bash
# World Flag Tracker 백엔드 서버 종료 스크립트 (PID 기반)

PID_FILE="server.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  rm -f "$PID_FILE"
else
  # PID 파일이 없으면 pgrep으로 찾기
  PID=$(pgrep -f "node index.js" | head -n 1)
fi

if [ -z "$PID" ]; then
  echo "서버 프로세스가 실행되지 않고 있습니다."
  exit 0
fi

echo "SIGTERM 전송: $PID"
kill -TERM "$PID"

# 종료 대기 (타임아웃 5초)
TIMEOUT=5
ELAPSED=0
while [ $ELAPSED -lt $TIMEOUT ]; do
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "서버가 정상적으로 종료되었습니다."
    exit 0
  fi
  sleep 0.5
  ELAPSED=$((ELAPSED + 1))
done

echo "종료 시간이 초과되어 강제 종료합니다."
kill -9 "$PID"
exit 1