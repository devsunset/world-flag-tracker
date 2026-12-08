@echo off
cd /d "%~dp0..\server"
node stop-mongodb.js
if errorlevel 1 pause
