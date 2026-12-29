#!/usr/bin/env bash
set -euo pipefail

# Quotation Intelligence System (QIN) - Linux Backend Dev Service
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [[ -d ".venv" ]]; then
  # shellcheck disable=SC1091
  source ".venv/bin/activate"
  echo "[OK] Activated .venv"
fi

PYTHON_BIN="$(command -v python3 || command -v python || true)"
if [[ -z "$PYTHON_BIN" ]]; then
  echo "[ERROR] Python 3 is not installed or not in PATH."
  exit 1
fi

echo "Checking dependencies..."
if ! "$PYTHON_BIN" -c "import fastapi, uvicorn, sqlalchemy, pydantic_settings, pymupdf" >/dev/null 2>&1; then
  echo "Installing required packages..."
  "$PYTHON_BIN" -m pip install -r requirements.txt
fi

echo "Launching Uvicorn ASGI Server on http://0.0.0.0:3010 ..."
exec "$PYTHON_BIN" -m uvicorn app.main:app --host 0.0.0.0 --port 3010 --reload
