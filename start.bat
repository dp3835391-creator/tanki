@echo off
cd /d "%~dp0"
title T-80BVM - Three.js viewer

where node >nul 2>nul
if %errorlevel%==0 (
  node server.js %*
  goto :eof
)

set "NODE_EXE=%USERPROFILE%\Documents\tools\node-v26.14.0-win-x64\node.exe"
if exist "%NODE_EXE%" (
  "%NODE_EXE%" server.js %*
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo Node.js not found - using Python http.server on port 8181
  start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:8181/"
  python -m http.server 8181 --bind 127.0.0.1
  goto :eof
)

echo Node.js / Python not found. Install Node.js and run start.bat again.
pause
