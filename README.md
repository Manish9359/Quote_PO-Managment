<div align="center">

# Quotation Intelligence System (QIN)

**Enterprise procurement, quotation analytics, technical specification matrix, and multi-engine OCR platform.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=flat-square&logo=python&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.x-D71F00?style=flat-square)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Modules & Capabilities](#modules--capabilities)
- [Getting Started](#getting-started)
- [Database Configuration & Cross-DB Restore](#database-configuration--cross-db-restore)
- [Initial Administrator Setup](#initial-administrator-setup)
- [Project Structure](#project-structure)
- [API Endpoints](#api-endpoints)
- [Testing & Quality Checks](#testing--quality-checks)

---

## Overview

**Quotation Intelligence System (QIN)** helps engineering, procurement, commercial, and project teams turn vendor PDFs, spreadsheets, and historical bid logs into structured quotation intelligence. It combines multi-engine OCR extraction, engineering attribute normalization, price anomaly detection, quote validity tracking, Excel workbook exports, and customizable formal proposal generation in a single deployable application.

### Key Highlights

- **Unified ASGI Deployment:** FastAPI natively serves both the REST APIs (`/api/v1/*`, `/api/*`) and the compiled React SPA (`dist/`) on a single port (`3010`).
- **Multi-Engine PDF Extraction:** Consensus pipeline combining PyMuPDF, Tesseract OCR, RapidOCR, and Docling (`auto_consensus`) with bounding-box inspection and human-in-the-loop review.
- **Commercial & Pricing Intelligence:** Normalized nominal sizing/ratings across manufacturers, price outlier flags, expiring-quote radar alerts, and side-by-side vendor comparisons.
- **Live Sync & Session Protection:** Automatic query cache invalidation after mutations and on focus, live `/api/v1/health` backend status checks, and a 15-minute inactivity auto-logout timer that resets while users are active.
- **Multi-Database Support:** Works out of the box with SQLite for local setups or connects to PostgreSQL, MySQL/MariaDB, Microsoft SQL Server, or any custom SQLAlchemy URL.

---

## Architecture

```text
Unified Host (http://localhost:3010 | http://0.0.0.0:3010)
├── FastAPI + Uvicorn ASGI Backend
│   ├── REST APIs (/api/v1/* and legacy /api/* endpoints)
│   ├── SQLAlchemy 2.x ORM + Alembic Migrations (SQLite / PostgreSQL / MySQL / MSSQL)
│   ├── Auth & RBAC (Argon2id / passlib hashing, PyJWT, HTTP-only session cookies)
│   ├── Document Ingestion (PyMuPDF, Tesseract OCR, RapidOCR, Docling)
│   └── Reporting & Seeding (openpyxl, pandas, baseline JSON seed datasets)
└── Compiled React SPA (dist/ with HTML5 pushState fallback)
    ├── React 19 + TypeScript 6 + Vite 8 + Tailwind CSS v4
    ├── TanStack Query v5 + React Router v7 + React Hook Form + Zod
    └── Recharts 3 + Three.js (3D IndustrialOrb) + SheetJS (xlsx) + Lucide Icons
```

---

## Modules & Capabilities

| Route | View | Description |
| :--- | :--- | :--- |
| `/` | **Executive Dashboard** | Procurement KPIs, vendor distribution charts, recent import metrics, and quick actions. |
| `/search` | **Quotation & PO Search** | Cascading technical filters, price anomaly flags, quote validity tracking & extension email drafts, Excel import/export, and side-by-side comparison. |
| `/vendors` | **Vendor Directory** | Supplier profiles, contacts, and linked quotations / purchase orders. |
| `/price-intelligence` | **Price Intelligence** | Unit-rate comparison across manufacturers with normalized nominal sizes and pressure ratings. |
| `/analysis` | **Engineering Analysis** | Parameterized technical specification matrix across instrument groups and models. |
| `/import` | **Document Import & OCR** | PDF ingestion queue, multi-engine extraction, bounding-box locator, and line-item approval workflow. |
| `/saved-searches` | **Saved Searches** | Reusable search templates that execute directly in `/search`. |
| `/reports` | **Reports & Proposals** | Selection cart, multi-sheet Excel exports, and customizable printable Formal Proposal builder. |
| `/projects` | **Project & SO Tracking** | Project context and Sales Order (SO) tracking *(Admin only)*. |
| `/audit` | **Audit History** | Record inspection, mutation, and system activity audit logs *(Admin only)*. |
| `/admin` | **Administration Studio** | Branding settings, 5 UI themes, proposal defaults, RBAC user permissions, custom fields, and JSON backups *(Admin only)*. |
| `/profile` | **Profile & Preferences** | Password updates and personal theme settings. |

---

## Getting Started

### Prerequisites

- **Node.js** `18+` and **npm**
- **Python** `3.12+`
- *(Optional, for scanned PDF OCR)* [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) installed locally (configure `TESSERACT_CMD` in `backend/.env` if not in `PATH`).

### 1. Clone the Repository

```bash
git clone <repository-url>
cd quotation-intelligence-system
```

### 2. Install Dependencies

```bash
# Frontend dependencies
npm install

# Python virtual environment (recommended)
python -m venv backend/.venv

# Activate venv:
#   Windows (PowerShell): backend\.venv\Scripts\Activate.ps1
#   Windows (CMD):        backend\.venv\Scripts\activate.bat
#   macOS / Linux:        source backend/.venv/bin/activate

pip install -r backend/requirements.txt
```

### 3. Configuration (No `.env` Required)

QIN works out of the box **without a `.env` file**. Runtime database settings and an auto-generated `secret_key` are stored in `backend/qin_config.json`, configured automatically through the **Web UI Setup Wizard** (`/setup`) or the CLI launchers (`start.bat` / `start.sh`).

*(Optional)* If you still prefer environment overrides, you can copy `backend/.env.example` to `backend/.env`.

<details>
<summary>Optional Environment Variables (from <code>backend/.env.example</code>)</summary>

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `HOST` / `PORT` | `0.0.0.0` / `3010` | ASGI bind host and port |
| `SECRET_KEY` | Auto-generated in `backend/qin_config.json` | Session & JWT signing secret |
| `DATABASE_URL` | Managed via UI Setup Wizard / `qin_config.json` | SQLAlchemy connection string |
| `TESSERACT_CMD` | Auto-detected via `PATH` | Path to Tesseract binary |
| `PDF_EXTRACTION_DEFAULT_MODE` | `auto_consensus` | Multi-engine PDF extraction strategy |
| `CORS_ORIGINS` | `["http://localhost:5173","http://localhost:3010"]` | Allowed frontend dev/prod origins |

</details>

### 4. Run the Application

#### Option A: Windows Interactive Launcher

Double-click or run [`start.bat`](./start.bat). It launches the unified server on `http://localhost:3010`, opens your browser automatically to the **Web UI Setup Wizard** (`/setup`), and includes options for CLI DB setup, fresh-start resets, frontend rebuilds, and system diagnostics.

#### Option B: Linux Installer & Interactive Launcher

Run the automated Linux installer (supports Ubuntu/Debian `apt`, Fedora/RHEL `dnf`/`yum`, and Arch `pacman`):

```bash
chmod +x install_linux.sh start.sh backend/start_backend.sh
./install_linux.sh
./start.sh
```

For headless servers or `systemd` background deployment:

```bash
./install_linux.sh --with-systemd
# Or launch non-interactively:
./start.sh --serve
```

#### Option C: Direct Terminal Launch (Unified Production Mode)

```bash
npm run build
python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 3010
```

Open **`http://localhost:3010`** in your browser. On a fresh installation, QIN automatically opens **`/setup`** so you can select your database engine and create your Administrator account.

#### Option D: Development HMR Mode

Run the FastAPI backend and Vite dev server (`http://localhost:5173`, proxying `/api/*` to `http://localhost:3010` via [`vite.config.ts`](./vite.config.ts)) in two terminals:

```bash
# Terminal 1 — FastAPI backend with auto-reload (port 3010)
# Windows:
backend\start_backend.bat
# Linux / macOS:
./backend/start_backend.sh

# Terminal 2 — Vite React dev server (port 5173)
npm run dev
```

---

## Database Configuration & Cross-DB Restore

QIN supports **three storage engines**, selectable from the **Web UI Setup Wizard (`/setup`)** or CLI launchers:

| Engine | Storage Location / Format | Notes |
| :--- | :--- | :--- |
| **SQLite** *(Default)* | `backend/qin.db` (configurable) | Zero-config single-file relational database |
| **JSON Store** | `backend/data/qin_json_db.json` | Portable human-readable JSON file, atomically synced on every commit |
| **PostgreSQL** | `postgresql+psycopg2://<user>:<pass>@<host>:5432/<db>` | Enterprise multi-user DB (`CREATE DATABASE` supported automatically) |

> [!TIP]
> **Cross-Database Backup & Restore:** Full backups exported from **SQLite**, **JSON Store**, or **PostgreSQL** (`.json` snapshots via **Admin Studio → System Health & Backups** or `/setup`) can be restored into any other supported engine, including automatic PostgreSQL sequence synchronization.

---

## Initial Administrator Setup

QIN ships as a **clean, fresh installation** with **no hardcoded accounts and no sample/test data**:

1. Start the server and open **`http://localhost:3010`** (automatically redirects to `/setup` when unconfigured).
2. **Step 1 (Database):** Select **SQLite**, **JSON Store**, or **PostgreSQL**, test the connection, and click **Initialize Database** to create the schema and structural search-filter metadata.
3. **Step 2 (Administrator):** Enter your custom Administrator **Full Name**, **Username**, **Email**, and **Password** (or upload an existing `.json` backup to restore your data and users).

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── router.py              # Aggregated /api/v1 & legacy /api routes
│   │   │   └── routes/                # Modular FastAPI routes (incl. setup.py)
│   │   ├── core/                      # Runtime config (qin_config.json), security, RBAC
│   │   ├── db/                        # 3-engine DB manager, clean bootstrap & reset helpers
│   │   ├── models/                    # SQLAlchemy ORM models
│   │   ├── schemas/                   # Pydantic request/response contracts
│   │   ├── services/                  # Business logic, cross-DB backup, multi-engine OCR
│   │   └── main.py                    # FastAPI app lifespan, CORS & SPA static serving
│   ├── data/                          # Runtime JSON DB & backup snapshots (gitignored)
│   ├── migrations/                    # Alembic schema migration scripts
│   ├── tests/                         # Pytest test suite
│   ├── requirements.txt               # Python package requirements
│   ├── start_backend.bat              # Windows backend dev launcher
│   └── start_backend.sh               # Linux backend dev launcher
├── deploy/
│   └── qin.service                    # systemd unit template for Linux servers
├── src/
│   ├── api/                           # Typed API client & endpoint wrappers (incl. setupApi)
│   ├── components/                    # Layout shell, UI primitives, 3D orb & modals
│   ├── context/                       # Auth, Cart, Theme, and Toast React contexts
│   ├── lib/                           # Price intelligence, validity logic, Excel/print utils
│   └── pages/                         # Routed SPA pages (incl. SetupWizard.tsx)
├── install_linux.sh                   # Automated Linux installer (apt / dnf / yum / pacman)
├── package.json                       # Scripts & frontend dependencies
├── start.bat                          # Interactive Windows launcher & diagnostics
├── start.sh                           # Interactive/headless Linux launcher
└── vite.config.ts                     # Vite build & /api proxy configuration
```

---

## API Endpoints

Once running, interactive OpenAPI documentation is available at:

- **Swagger UI:** `http://localhost:3010/docs`
- **Health Endpoint:** `http://localhost:3010/api/v1/health`

<details>
<summary>Backend API Route Modules (<code>backend/app/api/routes/</code>)</summary>

- `setup.py` — First-time setup status, DB connection testing/configuration (SQLite/JSON/PostgreSQL), admin creation & cross-DB restore
- `auth.py` — Login, logout, session verification (`/api/me`), project context binding
- `users.py` — User CRUD & module/action RBAC permissions
- `dashboard.py` — Summary statistics & chart aggregations
- `quotations.py` — Quotation/PO CRUD, paginated search, filtering & saved searches
- `vendors.py` — Vendor directory, contacts & linked documents
- `specifications.py` — Engineering specification analysis datasets
- `price_intelligence.py` — Multi-vendor price benchmarks & outlier insights
- `documents.py` — PDF upload, OCR extraction queue, review & approval
- `reports.py` — Export & commercial reporting data
- `audit.py` — Activity & audit trail logs
- `company_settings.py` — Branding, proposal defaults & theme config
- `custom_fields.py` — Dynamic quotation metadata field definitions
- `search_config.py` — Configurable search filter definitions
- `health.py` — Live service, database dialect, and OCR health checks

</details>

---

## Testing & Quality Checks

### Backend (`pytest`)

```bash
cd backend
python -m pytest -v
```

Covers **61 automated tests** across authentication, RBAC permissions, quotations, pricing calculations, OCR/PDF extraction, Excel import/export, migrations, and legacy endpoint compatibility.

### Frontend (`oxlint` & TypeScript / Vite build)

```bash
npx oxlint src
npm run build
```
