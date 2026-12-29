# Quotation Intelligence System (QIN) - Backend

Production-ready enterprise Python backend built with **FastAPI**, **SQLAlchemy 2.x**, **Alembic**, **PostgreSQL** (with SQLite development fallback), and **PyMuPDF / OCR pipelines**.

---

## 1. Architecture Overview

```
backend/
├── app/
│   ├── api/
│   │   ├── dependencies.py          # DB session, session cookie/token auth, RBAC permissions
│   │   ├── router.py                # Mounts /api/v1 routes + /api legacy aliases
│   │   └── routes/
│   │       ├── auth.py              # Login, logout, me, session management
│   │       ├── users.py             # User CRUD, role & permissions management
│   │       ├── quotations.py        # Search, CRUD, compare, history
│   │       ├── specifications.py    # Engineering datasheets & valve/instrument parameters
│   │       ├── price_intelligence.py# Historical trends, vendor price comparisons
│   │       ├── documents.py         # Multi-PDF upload, OCR extraction, approval transaction
│   │       ├── custom_fields.py     # Administrator-configurable custom fields
│   │       ├── search_config.py     # Search filter configuration & saved searches
│   │       ├── company_settings.py  # Public branding & admin company settings
│   │       ├── dashboard.py         # Aggregate KPI counters & distribution metrics
│   │       ├── reports.py           # Multi-sheet Excel export & CSV export (formula sanitized)
│   │       ├── audit.py             # Read-only audit log query API
│   │       └── health.py            # System health and diagnostics endpoint
│   ├── core/
│   │   ├── config.py                # Typed settings from .env
│   │   ├── security.py              # Argon2id + legacy scrypt verification
│   │   ├── permissions.py           # RBAC permissions & role presets
│   │   ├── exceptions.py            # Domain exceptions & error types
│   │   └── logging.py               # Structured application logger
│   ├── db/
│   │   ├── base.py                  # DeclarativeBase, UUIDMixin, TimestampMixin
│   │   └── session.py               # SQLAlchemy engine & session factory
│   ├── models/                      # SQLAlchemy 2.x declarative models
│   ├── schemas/                     # Pydantic v2 validation models
│   └── services/                    # Business logic services
│       ├── auth_service.py
│       ├── quotation_service.py
│       ├── pricing_service.py
│       ├── pdf_extraction_service.py
│       ├── duplicate_detection_service.py
│       ├── export_service.py
│       └── audit_service.py
├── migrations/                      # Alembic migration scripts
├── scripts/
│   └── migrate_json_to_db.py        # Idempotent legacy JSON migration & reconciliation
├── tests/                           # Pytest automated test suite (29 tests)
├── .env.example                     # Environment variables template
├── alembic.ini                      # Alembic migration config
├── requirements.txt                 # Pinned dependencies
├── start_backend.bat                # Windows one-click launcher
└── run_tests.bat                    # Windows one-click test runner
```

---

## 2. Key Capabilities

1. **Dual API Routing**:
   - Modern RESTful versioned endpoints under `/api/v1/...`
   - Zero-breaking-change backward-compatible endpoints under `/api/...` (`/api/data`, `/api/auth/login`, `/api/users`, etc.) so the existing React frontend continues to function seamlessly.
2. **Security & RBAC**:
   - Secure Argon2id password hashing + backward-compatible `scrypt` verification for existing accounts.
   - HTTP-only cookie sessions + Authorization Bearer header support.
   - Server-side permission enforcement on all sensitive routes.
3. **Multi-PDF Document & OCR Ingestion**:
   - Multi-file batch streaming upload.
   - SHA-256 duplicate detection.
   - PyMuPDF text & table extraction with Tesseract OCR fallback for scanned pages.
   - Transactional approval workflow creating permanent quotation, line items, and engineering specs.
4. **Price Intelligence**:
   - Statistical metrics (min, max, avg, median, spread).
   - Historical pricing trends with mandatory currency homogeneity checks.
   - Vendor comparison matrix.
5. **Reporting & Exports**:
   - Professional 5-sheet Excel workbook export (`openpyxl`).
   - Formula injection sanitization on all CSV and Excel exports (escaping `=`, `+`, `-`, `@`).
6. **Idempotent Data Migration**:
   - `scripts/migrate_json_to_db.py` imports legacy `database.json`, `analysis_db.json`, `users.json`, `settings.json`, and `saved_searches.json` with dry-run support and detailed reconciliation reports.

---

## 3. Quick Start (Windows LAN)

### Step 1: Install Dependencies
```bash
pip install -r requirements.txt
```

### Step 2: Configure Environment
Copy `.env.example` to `.env`:
```bash
copy .env.example .env
```
To use PostgreSQL:
```ini
DATABASE_URL=postgresql+psycopg2://qin_user:securepassword@localhost:5432/qin_production
```
To use SQLite development:
```ini
DATABASE_URL=sqlite:///d:/Quote/backend/qin.db
```

### Step 3: Run Database Migration
```bash
python scripts/migrate_json_to_db.py
```

### Step 4: Run Tests
```bash
python -m pytest -v
```

### Step 5: Start Backend Server
Double-click `start_backend.bat` or run:
```bash
python -m uvicorn app.main:app --host 0.0.0.0 --port 3010 --reload
```

Interactive OpenAPI documentation is available at:
- **Swagger UI**: `http://localhost:3010/docs`
- **ReDoc**: `http://localhost:3010/redoc`
