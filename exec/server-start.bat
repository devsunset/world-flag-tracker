@echo off
call "%~dp0mongodb-start.bat"
if errorlevel 1 exit /b 1
cd /d "%~dp0..\server"
if errorlevel 1 (
  echo Could not find the server folder: "%~dp0..\server"
  pause
  exit /b 1
)
if not exist ".env" (
  copy ".env.sample" ".env" >nul
  echo Created server\.env from server\.env.sample.
  echo Set MONGODB_URI and MONGODB_SHUTDOWN_URI in server\.env, then run this file again.
  pause
  exit /b 1
)
npm run start:dev
pause
