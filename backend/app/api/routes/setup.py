"""
First-Time Setup, Database Engine Configuration (SQLite / JSON / PostgreSQL),
Admin Account Creation, and Cross-Database Restore Endpoints.
No .env file required — configuration is stored in backend/qin_config.json.
"""
import json
import re
from pathlib import Path
from typing import Optional, Any, Dict, Literal
from urllib.parse import quote_plus, urlparse

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user_optional
from app.core.config import (
    BASE_DIR,
    settings,
    load_runtime_config,
    save_runtime_config,
)
from app.core.permissions import AppPermission
from app.core.security import hash_password
from app.core.logging import logger
from app.db.bootstrap import initialize_database_schema
from app.db.session import SessionLocal, get_engine, reconfigure_database
from app.models.configuration import SystemSetting
from app.models.quotation import Quotation, Vendor
from app.models.user import User
from app.services.auth_service import AuthService
from app.services.db_backup_service import DbBackupService

router = APIRouter(prefix="/setup", tags=["Setup & Database Configuration"])

_SAFE_PG_IDENT = re.compile(r"^[A-Za-z0-9_.-]+$")


class DbConfigPayload(BaseModel):
    dbType: Literal["sqlite", "json", "postgresql"] = "sqlite"
    sqlitePath: Optional[str] = None
    jsonPath: Optional[str] = None
    pgHost: str = "localhost"
    pgPort: int = 5432
    pgDatabase: str = "qin"
    pgUser: str = "postgres"
    pgPassword: str = ""
    createIfMissing: bool = True


class CreateAdminPayload(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    email: str = Field(..., min_length=5, max_length=120)
    name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    companyName: Optional[str] = None


class SetupRestorePayload(BaseModel):
    backup: Optional[Dict[str, Any]] = None
    tables: Optional[Dict[str, Any]] = None
    rows: Optional[list] = None
    filename: Optional[str] = None


def _resolve_local_path(raw: Optional[str], default_rel: str) -> Path:
    val = (raw or "").strip() or default_rel
    p = Path(val)
    if not p.is_absolute():
        p = BASE_DIR / p
    return p


def _build_connection_params(payload: DbConfigPayload) -> Dict[str, str]:
    db_type = payload.dbType.lower()
    if db_type == "sqlite":
        db_file = _resolve_local_path(payload.sqlitePath, "qin.db")
        url = f"sqlite:///{db_file.as_posix()}"
        return {
            "db_type": "sqlite",
            "database_url": url,
            "sqlite_path": db_file.as_posix(),
            "json_db_path": settings.JSON_DB_PATH,
        }
    if db_type == "json":
        json_file = _resolve_local_path(payload.jsonPath, "data/qin_json_db.json")
        return {
            "db_type": "json",
            "database_url": "sqlite:///:memory:",
            "sqlite_path": "",
            "json_db_path": json_file.as_posix(),
        }
    if db_type == "postgresql":
        db_name = (payload.pgDatabase or "qin").strip()
        if not _SAFE_PG_IDENT.match(db_name):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="PostgreSQL database name may only contain letters, numbers, underscores, hyphens, and dots.",
            )
        user = quote_plus((payload.pgUser or "postgres").strip())
        pw = quote_plus(payload.pgPassword or "")
        host = (payload.pgHost or "localhost").strip()
        port = int(payload.pgPort or 5432)
        url = f"postgresql+psycopg2://{user}:{pw}@{host}:{port}/{db_name}"
        maint_url = f"postgresql+psycopg2://{user}:{pw}@{host}:{port}/postgres"
        return {
            "db_type": "postgresql",
            "database_url": url,
            "maintenance_url": maint_url,
            "pg_database": db_name,
            "pg_host": host,
            "pg_port": str(port),
            "pg_user": (payload.pgUser or "postgres").strip(),
            "json_db_path": settings.JSON_DB_PATH,
        }
    raise HTTPException(status_code=400, detail=f"Unsupported database type: {payload.dbType}")


def _check_has_admin() -> bool:
    if not settings.is_db_configured:
        return False
    db = SessionLocal()
    try:
        return (
            db.query(User)
            .filter(User.role == "admin", User.is_active == True)
            .count()
            > 0
        )
    except Exception:
        return False
    finally:
        db.close()


def _require_setup_or_admin(current_user: Optional[User]) -> None:
    if not settings.is_db_configured or not _check_has_admin():
        return
    if current_user is not None and (
        str(current_user.role or "").lower() == "admin" or current_user.is_superuser
    ):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Administrator privileges required to modify database configuration.",
    )


@router.get("/status")
def get_setup_status():
    """Return whether database & admin account are configured (public, safe metadata only)."""
    cfg = load_runtime_config()
    configured = bool(cfg.get("configured", False))
    db_type = settings.DB_TYPE
    db_connected = False
    db_dialect = None
    has_admin = False
    counts = {"users": 0, "quotations": 0, "vendors": 0}

    if configured:
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
            db_connected = True
            db_dialect = get_engine().dialect.name
            counts["users"] = db.query(User).count()
            has_admin = (
                db.query(User)
                .filter(User.role == "admin", User.is_active == True)
                .count()
                > 0
            )
            counts["quotations"] = db.query(Quotation).count()
            counts["vendors"] = db.query(Vendor).count()
        except Exception as e:
            logger.warning(f"Setup status DB probe failed: {e}")
        finally:
            db.close()

    pg_info = None
    if db_type == "postgresql" and settings.DATABASE_URL.startswith("postgresql"):
        parsed = urlparse(settings.DATABASE_URL)
        pg_info = {
            "host": parsed.hostname or "localhost",
            "port": parsed.port or 5432,
            "database": (parsed.path or "/qin").lstrip("/"),
            "user": parsed.username or "postgres",
        }

    return {
        "configured": configured,
        "dbConnected": db_connected,
        "hasAdmin": has_admin,
        "needsSetup": (not configured) or (not db_connected) or (not has_admin),
        "dbType": db_type,
        "dbDialect": db_dialect,
        "sqlitePath": cfg.get("sqlite_path") or "qin.db",
        "jsonPath": cfg.get("json_db_path") or "data/qin_json_db.json",
        "pgInfo": pg_info,
        "counts": counts,
    }


@router.post("/test-db")
def test_database_connection(
    payload: DbConfigPayload,
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Test connectivity for SQLite, JSON, or PostgreSQL before applying."""
    _require_setup_or_admin(current_user)
    params = _build_connection_params(payload)
    db_type = params["db_type"]

    if db_type == "sqlite":
        db_file = Path(params["sqlite_path"])
        try:
            db_file.parent.mkdir(parents=True, exist_ok=True)
            test_eng = create_engine(params["database_url"], connect_args={"check_same_thread": False})
            with test_eng.connect() as conn:
                conn.execute(text("SELECT 1"))
            test_eng.dispose()
            return {
                "ok": True,
                "dbType": "sqlite",
                "databaseExists": db_file.is_file(),
                "message": f"SQLite storage ready at {db_file.as_posix()}",
            }
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"SQLite connection failed: {e}")

    if db_type == "json":
        json_file = Path(params["json_db_path"])
        try:
            json_file.parent.mkdir(parents=True, exist_ok=True)
            if json_file.is_file():
                raw = json_file.read_text(encoding="utf-8").strip()
                if raw:
                    parsed = json.loads(raw)
                    if not isinstance(parsed, dict) or "tables" not in parsed:
                        raise ValueError("Existing JSON file is not a valid QIN JSON database.")
            return {
                "ok": True,
                "dbType": "json",
                "databaseExists": json_file.is_file(),
                "message": f"JSON database storage ready at {json_file.as_posix()}",
            }
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"JSON storage check failed: {e}")

    # PostgreSQL
    try:
        test_eng = create_engine(params["database_url"], pool_pre_ping=True)
        with test_eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        test_eng.dispose()
        return {
            "ok": True,
            "dbType": "postgresql",
            "databaseExists": True,
            "canCreateDatabase": False,
            "message": f"Connected to PostgreSQL database '{params['pg_database']}' successfully.",
        }
    except Exception as target_err:
        err_str = str(target_err).lower()
        if "does not exist" in err_str:
            try:
                maint_eng = create_engine(params["maintenance_url"], pool_pre_ping=True)
                with maint_eng.connect() as conn:
                    conn.execute(text("SELECT 1"))
                maint_eng.dispose()
                return {
                    "ok": True,
                    "dbType": "postgresql",
                    "databaseExists": False,
                    "canCreateDatabase": True,
                    "message": f"PostgreSQL server reachable. Database '{params['pg_database']}' will be created automatically.",
                }
            except Exception as maint_err:
                raise HTTPException(status_code=400, detail=f"PostgreSQL connection failed: {maint_err}")
        raise HTTPException(status_code=400, detail=f"PostgreSQL connection failed: {target_err}")


@router.post("/configure-db")
def configure_database(
    payload: DbConfigPayload,
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    Configure SQLite, JSON, or PostgreSQL, create database/tables if needed,
    and run clean structural auto-seed (no test/sample records, no hardcoded users).
    """
    _require_setup_or_admin(current_user)
    params = _build_connection_params(payload)
    db_type = params["db_type"]

    if db_type == "postgresql" and payload.createIfMissing:
        try:
            probe_eng = create_engine(params["database_url"], pool_pre_ping=True)
            with probe_eng.connect() as conn:
                conn.execute(text("SELECT 1"))
            probe_eng.dispose()
        except Exception as e:
            if "does not exist" in str(e).lower():
                maint_eng = create_engine(
                    params["maintenance_url"],
                    isolation_level="AUTOCOMMIT",
                    pool_pre_ping=True,
                )
                try:
                    with maint_eng.connect() as conn:
                        conn.execute(text(f'CREATE DATABASE "{params["pg_database"]}"'))
                    logger.info(f"Created PostgreSQL database '{params['pg_database']}'")
                finally:
                    maint_eng.dispose()
            else:
                raise HTTPException(status_code=400, detail=f"PostgreSQL connection failed: {e}")

    try:
        new_eng = reconfigure_database(
            db_type=db_type,
            database_url=params["database_url"],
            json_db_path=params.get("json_db_path"),
        )
        db = SessionLocal()
        try:
            seed_stats = initialize_database_schema(new_eng, db)
            has_admin = (
                db.query(User)
                .filter(User.role == "admin", User.is_active == True)
                .count()
                > 0
            )
        finally:
            db.close()

        save_runtime_config(
            {
                "configured": True,
                "db_type": db_type,
                "database_url": params["database_url"],
                "sqlite_path": params.get("sqlite_path", ""),
                "json_db_path": params.get("json_db_path", ""),
            }
        )

        return {
            "ok": True,
            "dbType": db_type,
            "dialect": new_eng.dialect.name,
            "hasAdmin": has_admin,
            "seedStats": seed_stats,
            "message": f"Database ({db_type.upper()}) initialized and schema ready.",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to configure database ({db_type}): {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Database initialization failed: {e}")


@router.post("/create-admin")
def create_initial_admin(
    payload: CreateAdminPayload,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Create the initial Administrator account (only allowed when no active admin exists)."""
    if not settings.is_db_configured:
        raise HTTPException(status_code=400, detail="Please configure the database before creating an administrator.")

    existing_admin = (
        db.query(User)
        .filter(User.role == "admin", User.is_active == True)
        .first()
    )
    if existing_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="An administrator account already exists. Please sign in.",
        )

    username = payload.username.strip()
    email = payload.email.strip().lower()
    if db.query(User).filter((User.username == username) | (User.email == email)).first():
        raise HTTPException(status_code=400, detail="A user with that username or email already exists.")

    admin = User(
        username=username,
        email=email,
        name=payload.name.strip(),
        designation="System Administrator",
        role="admin",
        hashed_password=hash_password(payload.password),
        permissions=AppPermission.all_permissions(),
        user_metadata={"designation": "System Administrator"},
        is_active=True,
        is_superuser=True,
    )
    db.add(admin)

    if payload.companyName and payload.companyName.strip():
        setting = db.query(SystemSetting).filter(SystemSetting.key == "companyName").first()
        if setting:
            setting.value = payload.companyName.strip()
        else:
            db.add(
                SystemSetting(
                    key="companyName",
                    value=payload.companyName.strip(),
                    category="branding",
                    is_public=True,
                )
            )

    db.commit()
    db.refresh(admin)

    # Auto-sign-in the newly created administrator
    ip_address = request.client.host if request.client else None
    user_agent = request.headers.get("User-Agent")
    _, session = AuthService.authenticate_user(
        db=db,
        username=username,
        password=payload.password,
        ip_address=ip_address,
        user_agent=user_agent,
    )

    response.set_cookie(
        key="qin_session",
        value=session.session_token,
        max_age=86400 * 7,
        httponly=True,
        samesite="lax",
        secure=False,
    )
    response.set_cookie(
        key="sid",
        value=session.session_token,
        max_age=86400 * 7,
        httponly=True,
        samesite="lax",
        secure=False,
    )

    return {
        "ok": True,
        "message": "Administrator account created successfully.",
        "user": {
            "id": admin.id,
            "username": admin.username,
            "email": admin.email,
            "name": admin.name,
            "role": admin.role,
        },
    }


@router.post("/restore-backup")
def setup_restore_backup(
    payload: SetupRestorePayload,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    Restore a backup exported from any supported database (SQLite, JSON, or PostgreSQL)
    into the currently active database.
    """
    if not settings.is_db_configured:
        raise HTTPException(status_code=400, detail="Please configure the database before restoring a backup.")

    _require_setup_or_admin(current_user)

    backup_obj = payload.backup if isinstance(payload.backup, dict) else None
    if not backup_obj and isinstance(payload.tables, dict):
        backup_obj = {"tables": payload.tables}

    if backup_obj and isinstance(backup_obj.get("tables"), dict):
        restored_count = DbBackupService.restore_full_backup(db, backup_obj)
    elif isinstance(payload.rows, list) and len(payload.rows) > 0:
        from app.api.router import restore_database_from_records
        restored_count = restore_database_from_records(db, payload.rows)
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid backup file. Expected { tables: {...} } or non-empty { rows: [...] }.",
        )

    has_admin = (
        db.query(User)
        .filter(User.role == "admin", User.is_active == True)
        .count()
        > 0
    )

    return {
        "ok": True,
        "recordCount": restored_count,
        "hasAdmin": has_admin,
        "dbType": settings.DB_TYPE,
        "message": f"Restored {restored_count} records into {settings.DB_TYPE.upper()} database.",
    }
