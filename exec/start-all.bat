@echo off
setlocal
if not exist "%~dp0..\server\.env" (
  echo Missing server\.env. Configure it from server\.env.sample first.
  exit /b 1
)
call "%~dp0mongodb-start.bat"
if errorlevel 1 exit /b 1
start "World Flag Tracker Server" cmd.exe /k call "%~dp0server-start.bat"
timeout /t 2 /nobreak >nul
start "World Flag Tracker Client" cmd.exe /k call "%~dp0client-start.bat"
echo MongoDB, server, and client startup commands were launched.
echo Client: http://localhost:3000
