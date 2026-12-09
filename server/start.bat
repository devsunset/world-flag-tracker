@echo off
:: World Flag Tracker 서버 시작 배치 파일
:: server 폴더에서 직접 실행하세요.
:: 환경 변수(.env)는 서버 폴더에 있어야 적용됩니다.

cd "%~dp0"

:: node 실행 (환경 변수 로딩은 index.js 내부에서 수행)
echo 서버를 시작합니다...
node index.js %*

echo.
echo 서버가 종료되었습니다.