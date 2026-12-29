@echo off
setlocal enabledelayedexpansion
title Quotation Intelligence System (QIN) - Windows Launcher

cd /d "%~dp0"
set "APP_PORT=3010"

:main_menu
cls
echo ======================================================================
echo   Quotation Intelligence System (QIN) - Windows Server Launcher
echo   Unified Backend + Frontend : http://localhost:%APP_PORT%
echo   LAN Access                 : http://0.0.0.0:%APP_PORT%
echo   No .env file required (UI Setup Wizard + qin_config.json)
echo ======================================================================
echo.

:: 1. Activate backend\.venv if available
if exist "backend\.venv\Scripts\activate.bat" (
    call "backend\.venv\Scripts\activate.bat"
    echo [OK] Activated virtual environment: backend\.venv
)

:: 2. Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH.
    pause
    exit /b 1
)

echo.
echo Select an action:
echo   [1] Launch Server ^& Open Web UI (Recommended - configure DB ^& Admin in UI)
echo   [2] Quick CLI Database Setup (SQLite / JSON / PostgreSQL) ^& Launch
echo   [3] Fresh Start (Remove Temp Data, DB ^& Config) ^& Launch Setup Wizard
echo   [4] Rebuild Frontend (npm run build) ^& Launch
echo   [5] System Diagnostics (Python, Node, Drivers, Port %APP_PORT%)
echo   [0] Exit
echo.
set "CHOICE=1"
set /p "CHOICE=Enter choice [0-5] (Press Enter for 1): "

if "%CHOICE%"=="0" exit /b 0
if "%CHOICE%"=="1" goto :launch_server
if "%CHOICE%"=="2" goto :cli_db_setup
if "%CHOICE%"=="3" goto :fresh_start
if "%CHOICE%"=="4" goto :rebuild_and_launch
if "%CHOICE%"=="5" goto :diagnostics

echo [WARN] Invalid choice "%CHOICE%".
timeout /t 2 >nul
goto :main_menu

:cli_db_setup
echo.
echo Select Database Engine (saved to backend\qin_config.json - no .env needed):
echo   [1] SQLite      (Local single-file DB: backend\qin.db)
echo   [2] JSON Store  (Portable JSON DB: backend\data\qin_json_db.json)
echo   [3] PostgreSQL  (Enterprise LAN / Server DB)
echo   [0] Back to Main Menu
echo.
set "DB_CHOICE=1"
set /p "DB_CHOICE=Enter choice [0-3] (Press Enter for 1): "

if "%DB_CHOICE%"=="0" goto :main_menu

if "%DB_CHOICE%"=="1" (
    set "SQLITE_PATH=qin.db"
    set /p "SQLITE_PATH=SQLite DB path relative to backend\ [qin.db]: "
    python -c "import sys; sys.path.insert(0,'backend'); from pathlib import Path; from app.core.config import BASE_DIR, save_runtime_config; p=Path(r'!SQLITE_PATH!'.strip() or 'qin.db'); p=p if p.is_absolute() else (BASE_DIR / p); url=f'sqlite:///{p.as_posix()}'; save_runtime_config({'configured': True, 'db_type': 'sqlite', 'database_url': url, 'sqlite_path': p.as_posix(), 'json_db_path': ''}); print('[OK] Configured SQLite:', p)"
    goto :launch_server
)

if "%DB_CHOICE%"=="2" (
    set "JSON_PATH=data/qin_json_db.json"
    set /p "JSON_PATH=JSON DB path relative to backend\ [data/qin_json_db.json]: "
    python -c "import sys; sys.path.insert(0,'backend'); from pathlib import Path; from app.core.config import BASE_DIR, save_runtime_config; p=Path(r'!JSON_PATH!'.strip() or 'data/qin_json_db.json'); p=p if p.is_absolute() else (BASE_DIR / p); save_runtime_config({'configured': True, 'db_type': 'json', 'database_url': 'sqlite:///:memory:', 'sqlite_path': '', 'json_db_path': p.as_posix()}); print('[OK] Configured JSON DB:', p)"
    goto :launch_server
)

if "%DB_CHOICE%"=="3" (
    set "PG_HOST=localhost"
    set "PG_PORT=5432"
    set "PG_DB=qin"
    set "PG_USER=postgres"
    set "PG_PASS="
    set /p "PG_HOST=PostgreSQL Host [localhost]: "
    set /p "PG_PORT=PostgreSQL Port [5432]: "
    set /p "PG_DB=Database Name [qin]: "
    set /p "PG_USER=Username [postgres]: "
    set /p "PG_PASS=Password: "
    python -c "import sys, urllib.parse; sys.path.insert(0,'backend'); from app.core.config import save_runtime_config; u=urllib.parse.quote_plus(r'!PG_USER!'); pw=urllib.parse.quote_plus(r'!PG_PASS!'); url=f'postgresql+psycopg2://{u}:{pw}@!PG_HOST!:!PG_PORT!/!PG_DB!'; save_runtime_config({'configured': True, 'db_type': 'postgresql', 'database_url': url, 'sqlite_path': '', 'json_db_path': ''}); print('[OK] Saved PostgreSQL configuration to backend\\qin_config.json')"
    goto :launch_server
)

goto :cli_db_setup

:fresh_start
echo.
echo [WARN] This will remove all local databases (qin.db, qin_json_db.json),
echo        runtime config (qin_config.json), and temp uploaded files.
set "CONFIRM_RESET=N"
set /p "CONFIRM_RESET=Are you sure? [y/N]: "
if /i not "%CONFIRM_RESET%"=="Y" goto :main_menu

echo [INFO] Cleaning local databases, config, and temp files...
del /q /f "backend\qin.db*" >nul 2>&1
del /q /f "backend\qin_config.json" >nul 2>&1
del /q /f "backend\.env" >nul 2>&1
del /q /f "backend\data\*.json" >nul 2>&1
if exist "backend\data\backups" rmdir /s /q "backend\data\backups" >nul 2>&1
if exist "backend\storage\uploads" rmdir /s /q "backend\storage\uploads" >nul 2>&1
if exist "backend\storage\batches" rmdir /s /q "backend\storage\batches" >nul 2>&1
mkdir "backend\data\backups" >nul 2>&1
mkdir "backend\storage\uploads" >nul 2>&1
mkdir "backend\storage\batches" >nul 2>&1
echo [OK] Clean fresh state ready. You will configure DB & Admin in the Web UI.
timeout /t 2 >nul
goto :launch_server

:rebuild_and_launch
echo.
echo [INFO] Checking Node.js and building production React bundle...
if not exist "node_modules" (
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        goto :main_menu
    )
)
call npm run build
if errorlevel 1 (
    echo [ERROR] Frontend build failed.
    pause
    goto :main_menu
)
goto :launch_server

:diagnostics
echo.
echo --- System Diagnostics ---
python --version
node --version 2>nul || echo [WARN] Node.js not found in PATH
npm --version 2>nul || echo [WARN] npm not found in PATH
python -c "import fastapi, uvicorn, sqlalchemy, psycopg2; print('[OK] Core Python packages & PostgreSQL driver available')" 2>nul || echo [WARN] Some Python packages missing (run pip install -r backend\requirements.txt)
echo.
echo Checking port %APP_PORT%:
netstat -ano | findstr ":%APP_PORT% " || echo [OK] Port %APP_PORT% is free.
echo.
pause
goto :main_menu

:launch_server
echo.
:: Ensure Python dependencies are installed
python -c "import fastapi, uvicorn, sqlalchemy, pydantic_settings" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Installing backend Python dependencies...
    pip install -r backend\requirements.txt
    if errorlevel 1 (
        echo [ERROR] Failed to install backend dependencies.
        pause
        exit /b 1
    )
)

:: Build frontend automatically if dist\index.html is missing
if not exist "dist\index.html" (
    echo [INFO] dist\index.html not found. Building production React frontend...
    if not exist "node_modules" call npm install
    call npm run build
)

:: Check if port 3010 is already occupied
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%APP_PORT% " ^| findstr "LISTENING"') do (
    echo [WARN] Port %APP_PORT% is already in use by PID %%a.
    set "KILL_PID=N"
    set /p "KILL_PID=Terminate existing process %%a and continue? [y/N]: "
    if /i "!KILL_PID!"=="Y" (
        taskkill /F /PID %%a >nul 2>&1
        timeout /t 1 >nul
    )
)

echo [INFO] Starting Unified FastAPI Server on http://localhost:%APP_PORT% ...
echo [INFO] Opening browser automatically in 2 seconds...
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%APP_PORT%"

python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port %APP_PORT%
pause
