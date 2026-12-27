@echo off
rem Shows what will change and asks before doing anything.
cd /d "%~dp0backend"
if not exist node_modules call npm install --no-audit --no-fund --loglevel=error
chcp 65001 >nul
node src\scripts\load-register.js --undo
echo.
pause
