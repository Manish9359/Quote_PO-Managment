#!/usr/bin/env bash
set -euo pipefail

# Quotation Intelligence System (QIN) - Linux Server Launcher
# No .env file required — uses backend/qin_config.json + Web UI Setup Wizard.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"
APP_PORT="${PORT:-3010}"
HEADLESS=false

if [[ -d "backend/.venv" ]]; then
  # shellcheck disable=SC1091
  source "backend/.venv/bin/activate"
fi

PYTHON_BIN="$(command -v python3 || command -v python || true)"
if [[ -z "$PYTHON_BIN" ]]; then
  echo "[ERROR] Python 3 is not installed or not in PATH."
  exit 1
fi

open_browser_async() {
  if [[ "$HEADLESS" == "true" ]]; then
    return
  fi
  if [[ -n "${DISPLAY:-}" || -n "${WAYLAND_DISPLAY:-}" ]] && command -v xdg-open >/dev/null 2>&1; then
    (sleep 2 && xdg-open "http://localhost:${APP_PORT}" >/dev/null 2>&1) &
  fi
}

check_and_free_port() {
  local pids=""
  if command -v lsof >/dev/null 2>&1; then
    pids="$(lsof -tiTCP:"$APP_PORT" -sTCP:LISTEN 2>/dev/null || true)"
  elif command -v ss >/dev/null 2>&1; then
    pids="$(ss -lptn "sport = :$APP_PORT" 2>/dev/null | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u || true)"
  fi

  if [[ -n "$pids" ]]; then
    echo "[WARN] Port $APP_PORT is already in use by PID(s): $pids"
    read -r -p "Terminate existing process(es) and continue? [y/N]: " kill_ans
    if [[ "${kill_ans,,}" == "y" ]]; then
      kill $pids 2>/dev/null || true
      sleep 1
    fi
  fi
}

launch_server() {
  # Ensure Python dependencies are installed
  if ! "$PYTHON_BIN" -c "import fastapi, uvicorn, sqlalchemy, pydantic_settings" >/dev/null 2>&1; then
    echo "[INFO] Installing backend Python dependencies..."
    "$PYTHON_BIN" -m pip install -r backend/requirements.txt
  fi

  # Build frontend if missing
  if [[ ! -f "dist/index.html" ]]; then
    echo "[INFO] dist/index.html not found. Building production React frontend..."
    if [[ ! -d "node_modules" ]]; then
      npm install
    fi
    npm run build
  fi

  check_and_free_port

  echo "[INFO] Starting Unified FastAPI Server on http://localhost:${APP_PORT} ..."
  open_browser_async
  exec "$PYTHON_BIN" -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port "$APP_PORT"
}

cli_db_setup() {
  echo ""
  echo "Select Database Engine (saved to backend/qin_config.json - no .env needed):"
  echo "  [1] SQLite      (Local single-file DB: backend/qin.db)"
  echo "  [2] JSON Store  (Portable JSON DB: backend/data/qin_json_db.json)"
  echo "  [3] PostgreSQL  (Enterprise LAN / Server DB)"
  echo "  [0] Back to Main Menu"
  echo ""
  read -r -p "Enter choice [0-3] (Press Enter for 1): " db_choice
  db_choice="${db_choice:-1}"

  case "$db_choice" in
    0) return ;;
    1)
      read -r -p "SQLite DB path relative to backend/ [qin.db]: " sqlite_path
      sqlite_path="${sqlite_path:-qin.db}"
      "$PYTHON_BIN" -c "import sys; sys.path.insert(0,'backend'); from pathlib import Path; from app.core.config import BASE_DIR, save_runtime_config; p=Path(r'''$sqlite_path'''.strip() or 'qin.db'); p=p if p.is_absolute() else (BASE_DIR / p); url=f'sqlite:///{p.as_posix()}'; save_runtime_config({'configured': True, 'db_type': 'sqlite', 'database_url': url, 'sqlite_path': p.as_posix(), 'json_db_path': ''}); print('[OK] Configured SQLite:', p)"
      launch_server
      ;;
    2)
      read -r -p "JSON DB path relative to backend/ [data/qin_json_db.json]: " json_path
      json_path="${json_path:-data/qin_json_db.json}"
      "$PYTHON_BIN" -c "import sys; sys.path.insert(0,'backend'); from pathlib import Path; from app.core.config import BASE_DIR, save_runtime_config; p=Path(r'''$json_path'''.strip() or 'data/qin_json_db.json'); p=p if p.is_absolute() else (BASE_DIR / p); save_runtime_config({'configured': True, 'db_type': 'json', 'database_url': 'sqlite:///:memory:', 'sqlite_path': '', 'json_db_path': p.as_posix()}); print('[OK] Configured JSON DB:', p)"
      launch_server
      ;;
    3)
      read -r -p "PostgreSQL Host [localhost]: " pg_host; pg_host="${pg_host:-localhost}"
      read -r -p "PostgreSQL Port [5432]: " pg_port; pg_port="${pg_port:-5432}"
      read -r -p "Database Name [qin]: " pg_db; pg_db="${pg_db:-qin}"
      read -r -p "Username [postgres]: " pg_user; pg_user="${pg_user:-postgres}"
      read -r -s -p "Password: " pg_pass; echo ""
      "$PYTHON_BIN" -c "import sys, urllib.parse; sys.path.insert(0,'backend'); from app.core.config import save_runtime_config; u=urllib.parse.quote_plus(r'''$pg_user'''); pw=urllib.parse.quote_plus(r'''$pg_pass'''); url=f'postgresql+psycopg2://{u}:{pw}@$pg_host:$pg_port/$pg_db'; save_runtime_config({'configured': True, 'db_type': 'postgresql', 'database_url': url, 'sqlite_path': '', 'json_db_path': ''}); print('[OK] Saved PostgreSQL configuration to backend/qin_config.json')"
      launch_server
      ;;
    *)
      echo "[WARN] Invalid choice."
      ;;
  esac
}

fresh_start() {
  echo ""
  echo "[WARN] This will remove all local databases (qin.db, qin_json_db.json),"
  echo "       runtime config (qin_config.json), and temp uploaded files."
  read -r -p "Are you sure? [y/N]: " confirm_reset
  if [[ "${confirm_reset,,}" != "y" ]]; then
    return
  fi

  echo "[INFO] Cleaning local databases, config, and temp files..."
  rm -f backend/qin.db* backend/qin_config.json backend/.env backend/data/*.json
  rm -rf backend/data/backups/* backend/storage/uploads/* backend/storage/batches/*
  mkdir -p backend/data/backups backend/storage/uploads backend/storage/batches
  echo "[OK] Clean fresh state ready. Configure DB & Admin in the Web UI."
  sleep 1
  launch_server
}

diagnostics() {
  echo ""
  echo "--- System Diagnostics ---"
  "$PYTHON_BIN" --version
  node --version 2>/dev/null || echo "[WARN] Node.js not found in PATH"
  npm --version 2>/dev/null || echo "[WARN] npm not found in PATH"
  command -v tesseract >/dev/null 2>&1 && tesseract --version | head -n 1 || echo "[WARN] tesseract-ocr not found in PATH"
  "$PYTHON_BIN" -c "import fastapi, uvicorn, sqlalchemy, psycopg2; print('[OK] Core Python packages & PostgreSQL driver available')" 2>/dev/null || echo "[WARN] Some Python packages missing (run pip install -r backend/requirements.txt)"
  echo ""
  echo "Checking port ${APP_PORT}:"
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "sport = :$APP_PORT" | grep -q ":$APP_PORT" && ss -lptn "sport = :$APP_PORT" || echo "[OK] Port ${APP_PORT} is free."
  elif command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$APP_PORT" -sTCP:LISTEN || echo "[OK] Port ${APP_PORT} is free."
  fi
  echo ""
  read -r -p "Press Enter to return to menu..." _
}

# Handle non-interactive flags
for arg in "$@"; do
  case "$arg" in
    --serve|--headless)
      HEADLESS=true
      launch_server
      ;;
    --fresh)
      fresh_start
      exit 0
      ;;
    --rebuild)
      npm install && npm run build
      launch_server
      ;;
  esac
done

while true; do
  clear 2>/dev/null || true
  echo "======================================================================"
  echo "  Quotation Intelligence System (QIN) - Linux Server Launcher"
  echo "  Unified Backend + Frontend : http://localhost:${APP_PORT}"
  echo "  LAN Access                 : http://0.0.0.0:${APP_PORT}"
  echo "  No .env file required (UI Setup Wizard + qin_config.json)"
  echo "======================================================================"
  echo ""
  echo "Select an action:"
  echo "  [1] Launch Server & Open Web UI (Recommended - configure DB & Admin in UI)"
  echo "  [2] Quick CLI Database Setup (SQLite / JSON / PostgreSQL) & Launch"
  echo "  [3] Fresh Start (Remove Temp Data, DB & Config) & Launch Setup Wizard"
  echo "  [4] Rebuild Frontend (npm run build) & Launch"
  echo "  [5] System Diagnostics (Python, Node, Drivers, Tesseract, Port ${APP_PORT})"
  echo "  [0] Exit"
  echo ""
  read -r -p "Enter choice [0-5] (Press Enter for 1): " choice
  choice="${choice:-1}"

  case "$choice" in
    0) exit 0 ;;
    1) launch_server ;;
    2) cli_db_setup ;;
    3) fresh_start ;;
    4)
      npm install
      npm run build
      launch_server
      ;;
    5) diagnostics ;;
    *)
      echo "[WARN] Invalid choice '$choice'."
      sleep 1
      ;;
  esac
done
