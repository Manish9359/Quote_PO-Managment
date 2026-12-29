@echo off
setlocal enabledelayedexpansion
title Quotation Intelligence System - Backend Service
echo ======================================================================
echo Starting Quotation Intelligence System (QIN) Backend
echo Port: 3010 | Host: 0.0.0.0 (LAN Accessible)
echo No .env file required (uses backend\qin_config.json + UI Setup Wizard)
echo ======================================================================

cd /d "%~dp0"

:: Activate local venv if present
if exist ".venv\Scripts\activate.bat" (
    call ".venv\Scripts\activate.bat"
    echo [OK] Activated .venv
)

:: Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in system PATH.
    pause
    exit /b 1
)

:: Ensure dependencies are present
echo Checking dependencies...
python -c "import fastapi, uvicorn, sqlalchemy, pydantic_settings, pymupdf" >nul 2>&1
if errorlevel 1 (
    echo Installing required packages...
    pip install -r requirements.txt
)

:: Start ASGI server (schema & DB setup are handled automatically or via /setup UI)
echo Launching Uvicorn ASGI Server on http://0.0.0.0:3010 ...
python -m uvicorn app.main:app --host 0.0.0.0 --port 3010 --reload
pause
