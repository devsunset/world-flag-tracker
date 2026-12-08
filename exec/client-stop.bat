@echo off
setlocal
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":3000 .*LISTENING"') do (
  taskkill /F /T /PID %%P >nul 2>&1
  echo Client stopped.
  exit /b 0
)
echo Client is not running on port 3000.
