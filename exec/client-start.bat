@echo off
cd /d "%~dp0..\client"
if errorlevel 1 (
  echo Could not find the client folder: "%~dp0..\client"
  pause
  exit /b 1
)
npm run dev
pause
