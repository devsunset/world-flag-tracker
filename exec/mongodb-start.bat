@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0mongodb-start.ps1"
if errorlevel 1 (
  echo MongoDB did not start. Check C:\devspace\MongoDB\logs\mongod.log
  pause
  exit /b 1
)
