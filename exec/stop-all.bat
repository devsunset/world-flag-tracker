@echo off
setlocal
call "%~dp0client-stop.bat"
call "%~dp0server-stop.bat"
call "%~dp0mongodb-stop.bat"
echo World Flag Tracker services stopped.
