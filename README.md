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
- [Database Configuration](#database-configuration)
- [Default Accounts](#default-accounts)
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

### 3. Configure Environment

Copy the example environment file to `backend/.env` and customize values as needed:

```bash
cp backend/.env.example backend/.env
```

> [!NOTE]
> If `backend/.env` is omitted, QIN automatically defaults to a local SQLite database at `backend/qin.db`.

<details>
<summary>Key Environment Variables (from <code>backend/.env.example</code>)</summary>

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `HOST` / `PORT` | `0.0.0.0` / `3010` | ASGI bind host and port |
| `SECRET_KEY` | `replace-with-...` | Session & JWT signing secret |
| `DATABASE_URL` | `sqlite:///./backend/qin.db` | SQLAlchemy connection string |
| `TESSERACT_CMD` | `C:/Program Files/Tesseract-OCR/tesseract.exe` | Path to Tesseract binary |
| `PDF_EXTRACTION_DEFAULT_MODE` | `auto_consensus` | Multi-engine PDF extraction strategy |
| `CORS_ORIGINS` | `["http://localhost:5173","http://localhost:3010"]` | Allowed frontend dev/prod origins |

</details>

### 4. Run the Application

#### Option A: Windows Interactive Launcher

Double-click or run [`start.bat`](./start.bat). It launches the unified server on `http://localhost:3010`, opens your browser to the **Web UI Setup Wizard** (to choose SQLite, JSON Store, or PostgreSQL and create your Administrator account with no `.env` required), and supports fresh-start resets and diagnostics.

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

#### Option C: Production / Unified Mode

```bash
npm run build
npm run start
```

Open **`http://localhost:3010`** in your browser.

#### Option C: Development HMR Mode

Run the FastAPI backend and Vite dev server (`http://localhost:5173`, proxying `/api/*` to `http://localhost:3010` via [`vite.config.ts`](./vite.config.ts)) in two terminals:

```bash
# Terminal 1 — FastAPI backend with auto-reload (port 3010)
npm run server

# Terminal 2 — Vite React dev server (port 5173)
npm run dev
```

---

## Database Configuration

You can configure `DATABASE_URL` directly in `backend/.env` or interactively using [`start.bat`](./start.bat) (Windows):

| Engine | `DATABASE_URL` Format | Additional Driver |
| :--- | :--- | :--- |
| **SQLite** *(Default)* | `sqlite:///./backend/qin.db` | Built into Python |
| **PostgreSQL** | `postgresql+psycopg2://<user>:<pass>@<host>:5432/<db>` | `psycopg2-binary` *(included in requirements)* |
| **MySQL / MariaDB** | `mysql+pymysql://<user>:<pass>@<host>:3306/<db>` | `pip install pymysql` |
| **Microsoft SQL Server** | `mssql+pyodbc://<user>:<pass>@<host>:1433/<db>?driver=ODBC+Driver+17+for+SQL+Server` | `pip install pyodbc` + MS ODBC Driver |

> [!TIP]
> On startup, QIN validates the database connection and automatically creates/migrates required tables (`Base.metadata.create_all` plus vendor and document migrations).

---

## Default Accounts

On initial database bootstrap (`backend/app/main.py`), two starter accounts are seeded if missing:

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **System Administrator** | `admin` | `admin@quotation.local` | `ChangeMe123!` |
| **Engineer** | `engineer` | `engineer@company.com` | `Engineer123!` |

> [!IMPORTANT]
> Change both default passwords via `/profile` or `/admin` immediately after deployment on shared or production networks.

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── router.py              # Aggregated /api/v1 & legacy /api routes
│   │   │   └── routes/                # Modular FastAPI route handlers
│   │   ├── core/                      # Settings, security, RBAC permissions, logging
│   │   ├── db/                        # Engine/session setup & baseline JSON seeders
│   │   ├── models/                    # SQLAlchemy ORM models
│   │   ├── schemas/                   # Pydantic request/response contracts
│   │   ├── services/                  # Business logic, Excel import, multi-engine OCR
│   │   └── main.py                    # FastAPI app lifespan, CORS & SPA static serving
│   ├── data/                          # Seed datasets & JSON backup snapshots
│   ├── migrations/                    # Alembic schema migration scripts
│   ├── tests/                         # Pytest test suite
│   ├── .env.example                   # Environment template
│   └── requirements.txt               # Python package requirements
├── src/
│   ├── api/                           # Typed API client & endpoint wrappers
│   ├── components/                    # Layout shell, UI primitives, 3D orb & modals
│   ├── context/                       # Auth, Cart, Theme, and Toast React contexts
│   ├── lib/                           # Price intelligence, validity logic, Excel/print utils
│   └── pages/                         # Routed SPA pages
├── index.html
├── package.json                       # Scripts & frontend dependencies
├── start.bat                          # Interactive Windows DB configurator & launcher
├── tsconfig.app.json
└── vite.config.ts                     # Vite build & /api proxy configuration
```

---

## API Endpoints

Once running, interactive OpenAPI documentation is available at:

- **Swagger UI:** `http://localhost:3010/docs`
- **Health Endpoint:** `http://localhost:3010/api/v1/health`

<details>
<summary>Backend API Route Modules (<code>backend/app/api/routes/</code>)</summary>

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
