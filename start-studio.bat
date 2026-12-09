@echo off
cd /d "%~dp0"
netstat -ano | findstr ":8765 " >nul
if errorlevel 1 (
  start /min "Kinetic Studio Server" cmd /c "set PORT=8765 && node studio-server.js"
  timeout /t 1 /nobreak >nul
)
start "" "http://127.0.0.1:8765/studio.html"
