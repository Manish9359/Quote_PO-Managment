#!/usr/bin/env bash
set -euo pipefail

# Quotation Intelligence System (QIN) - Linux Installer
# Supports Ubuntu/Debian (apt), Fedora/RHEL/Rocky (dnf/yum), and Arch Linux (pacman).
# No .env file required — runtime config is managed via backend/qin_config.json and the Web UI Setup Wizard.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

WITH_SYSTEMD=false
SKIP_SYS_PKGS=false

for arg in "$@"; do
  case "$arg" in
    --with-systemd) WITH_SYSTEMD=true ;;
    --skip-system-packages) SKIP_SYS_PKGS=true ;;
    -h|--help)
      echo "Usage: ./install_linux.sh [OPTIONS]"
      echo "  --with-systemd          Install and enable a systemd service (qin.service)"
      echo "  --skip-system-packages  Skip apt/dnf/pacman system package installation"
      exit 0
      ;;
  esac
done

echo "======================================================================"
echo "  Quotation Intelligence System (QIN) - Linux Installer"
echo "======================================================================"

SUDO=""
if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    echo "[WARN] Not running as root and 'sudo' is unavailable. System packages may need manual install."
  fi
fi

if [[ "$SKIP_SYS_PKGS" == "false" ]]; then
  if command -v apt-get >/dev/null 2>&1; then
    echo "[INFO] Detected Debian/Ubuntu (apt). Installing prerequisites..."
    $SUDO apt-get update -y
    $SUDO apt-get install -y \
      python3 python3-venv python3-pip \
      nodejs npm \
      tesseract-ocr tesseract-ocr-eng \
      libpq-dev libgl1 libglib2.0-0 curl
  elif command -v dnf >/dev/null 2>&1; then
    echo "[INFO] Detected Fedora/RHEL (dnf). Installing prerequisites..."
    $SUDO dnf install -y \
      python3 python3-pip \
      nodejs npm \
      tesseract tesseract-langpack-eng \
      postgresql-devel mesa-libGL glib2 curl
  elif command -v yum >/dev/null 2>&1; then
    echo "[INFO] Detected RHEL/CentOS (yum). Installing prerequisites..."
    $SUDO yum install -y \
      python3 python3-pip \
      nodejs npm \
      tesseract \
      postgresql-devel mesa-libGL glib2 curl
  elif command -v pacman >/dev/null 2>&1; then
    echo "[INFO] Detected Arch Linux (pacman). Installing prerequisites..."
    $SUDO pacman -Sy --noconfirm \
      python python-pip \
      nodejs npm \
      tesseract tesseract-data-eng \
      postgresql-libs libglvnd glib2 curl
  else
    echo "[WARN] Unsupported package manager. Ensure Python 3.12+, Node.js 18+, npm, and tesseract-ocr are installed."
  fi
fi

# Verify Python & Node
if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] python3 is required but not installed."
  exit 1
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] Node.js and npm are required but not installed."
  exit 1
fi

echo "[INFO] Python: $(python3 --version)"
echo "[INFO] Node.js: $(node --version) | npm: $(npm --version)"

# Setup Python virtual environment
if [[ ! -d "backend/.venv" ]]; then
  echo "[INFO] Creating Python virtual environment at backend/.venv ..."
  python3 -m venv backend/.venv
fi

# shellcheck disable=SC1091
source backend/.venv/bin/activate
python -m pip install --upgrade pip
echo "[INFO] Installing backend Python dependencies..."
pip install -r backend/requirements.txt

# Install frontend dependencies & build production bundle
echo "[INFO] Installing Node.js dependencies..."
npm install
echo "[INFO] Building production React frontend..."
npm run build

# Ensure runtime directories and executable permissions
mkdir -p backend/data/backups backend/storage/uploads backend/storage/batches
chmod +x "$SCRIPT_DIR/install_linux.sh" "$SCRIPT_DIR/start.sh" "$SCRIPT_DIR/backend/start_backend.sh"

# Optional systemd installation
if [[ "$WITH_SYSTEMD" == "true" ]]; then
  if command -v systemctl >/dev/null 2>&1; then
    SERVICE_USER="${SUDO_USER:-$USER}"
    SERVICE_FILE="/etc/systemd/system/qin.service"
    echo "[INFO] Installing systemd unit at $SERVICE_FILE (User=$SERVICE_USER)..."
    $SUDO tee "$SERVICE_FILE" >/dev/null <<EOF
[Unit]
Description=Quotation Intelligence System (QIN)
After=network.target

[Service]
Type=simple
User=${SERVICE_USER}
WorkingDirectory=${SCRIPT_DIR}
ExecStart=${SCRIPT_DIR}/backend/.venv/bin/python -m uvicorn app.main:app --app-dir ${SCRIPT_DIR}/backend --host 0.0.0.0 --port 3010
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
    $SUDO systemctl daemon-reload
    $SUDO systemctl enable --now qin.service
    echo "[OK] systemd service 'qin.service' enabled and started."
  else
    echo "[WARN] systemctl not found; skipping systemd service setup."
  fi
fi

echo ""
echo "======================================================================"
echo "  [OK] QIN Linux Installation Complete!"
echo "  Start the server anytime with: ./start.sh"
echo "  Then open http://localhost:3010 to configure your DB & Admin in UI."
echo "======================================================================"
