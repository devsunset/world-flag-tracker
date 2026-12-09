#!/bin/bash
# World Flag Tracker 서버 시작 스크립트
# server 폴더에서 실행 시, 현재 디렉토리에서 node index.js를 구동합니다.

cd "$(dirname "$0")"
exec node index.js "$@"