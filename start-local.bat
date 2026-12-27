@echo off
rem Double-click this file to run the whole project on this computer.
setlocal
cd /d "%~dp0"
title GreenVault setup

if not exist backend\.env goto noenv
if not exist ml-service\.env goto noenv

echo [1/3] AI service packages...
cd ml-service
if not exist .venv python -m venv .venv
if errorlevel 1 goto failed
.venv\Scripts\python -m pip install -q --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
cd ..

echo [2/3] Backend packages...
cd backend
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 goto failed
cd ..

echo [3/3] Frontend packages...
cd frontend
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 goto failed
cd ..

start "AI service (8000)" /d "%~dp0ml-service" cmd /k ".venv\Scripts\python -m uvicorn app:app --port 8000"
start "Backend (5005)" /d "%~dp0backend" cmd /k "npm run dev"
start "Frontend (5173)" /d "%~dp0frontend" cmd /k "npm run dev"

echo.
echo Starting. The website opens in 15 seconds. Close the three black windows to stop it.
timeout /t 15 /nobreak >nul
start "" http://localhost:5173
exit /b 0

:noenv
echo backend\.env or ml-service\.env is missing. Copy .env.example to .env in each folder and fill it in.
pause
exit /b 1

:failed
echo.
echo Something did not install. Please send a photo of this window.
pause
exit /b 1
