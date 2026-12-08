@echo off
setlocal
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":4000 .*LISTENING"') do (
  taskkill /F /T /PID %%P >nul 2>&1
  echo Server stopped.
  exit /b 0
)
echo Server is not running on port 4000.
