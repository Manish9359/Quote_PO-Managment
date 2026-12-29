import json
import threading
from pathlib import Path
from typing import Generator, Optional
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.pool import StaticPool

from app.core.config import settings

_engine_lock = threading.Lock()
_json_io_lock = threading.Lock()
_is_hydrating_json = False
_listener_registered = False


def _build_engine(db_type: str, database_url: str) -> Engine:
    normalized = (db_type or "sqlite").strip().lower()
    if normalized == "json":
        return create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
            echo=False,
        )
    if normalized == "sqlite" or database_url.startswith("sqlite"):
        if database_url.startswith("sqlite:///") and not database_url.startswith("sqlite:///:memory:"):
            raw_path = database_url[len("sqlite:///"):]
            if raw_path:
                Path(raw_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
        return create_engine(
            database_url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
            echo=False,
        )
    return create_engine(
        database_url,
        pool_pre_ping=True,
        echo=False,
    )


def flush_json_database(target_engine: Optional[Engine] = None, json_path: Optional[str] = None) -> None:
    """Persist the in-memory SQLite store to the configured JSON database file."""
    if _is_hydrating_json or settings.DB_TYPE != "json":
        return
    path_str = json_path or settings.JSON_DB_PATH
    if not path_str:
        return
    target = Path(path_str)
    eng = target_engine or engine

    from app.services.db_backup_service import DbBackupService

    with _json_io_lock:
        temp_session = sessionmaker(autocommit=False, autoflush=False, bind=eng)()
        try:
            payload = DbBackupService.export_full_backup(temp_session, include_transient=True)
            payload["format"] = "qin-json-db"
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp_file = target.with_suffix(".tmp")
            tmp_file.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
            tmp_file.replace(target)
        finally:
            temp_session.close()


def load_json_database(target_engine: Engine, json_path: str) -> None:
    """Create schema and hydrate in-memory SQLite from an existing JSON database file."""
    global _is_hydrating_json
    from app.db.base import Base
    import app.models  # noqa: F401
    from app.services.db_backup_service import DbBackupService

    Base.metadata.create_all(bind=target_engine)
    path_obj = Path(json_path)
    if not path_obj.is_file():
        flush_json_database(target_engine, json_path)
        return

    raw_text = path_obj.read_text(encoding="utf-8").strip()
    if not raw_text:
        flush_json_database(target_engine, json_path)
        return

    payload = json.loads(raw_text)
    if isinstance(payload, dict) and isinstance(payload.get("tables"), dict):
        _is_hydrating_json = True
        temp_session = sessionmaker(autocommit=False, autoflush=False, bind=target_engine)()
        try:
            DbBackupService.restore_full_backup(temp_session, payload, include_transient=True)
        finally:
            temp_session.close()
            _is_hydrating_json = False


def _on_session_after_commit(session: Session) -> None:
    if settings.DB_TYPE == "json" and not _is_hydrating_json:
        flush_json_database(engine, settings.JSON_DB_PATH)


def _ensure_json_commit_listener() -> None:
    global _listener_registered
    if not _listener_registered:
        event.listen(Session, "after_commit", _on_session_after_commit)
        _listener_registered = True


engine: Engine = _build_engine(settings.DB_TYPE, settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
_ensure_json_commit_listener()


def get_engine() -> Engine:
    return engine


def reconfigure_database(
    db_type: str,
    database_url: str,
    json_db_path: Optional[str] = None,
) -> Engine:
    """Hot-swap the active SQLAlchemy engine and SessionLocal binding at runtime."""
    global engine
    normalized = (db_type or "sqlite").strip().lower()
    with _engine_lock:
        settings.DB_TYPE = normalized
        settings.DATABASE_URL = database_url
        if json_db_path:
            settings.JSON_DB_PATH = json_db_path

        new_engine = _build_engine(normalized, database_url)
        old_engine = engine
        engine = new_engine
        SessionLocal.configure(bind=new_engine)
        _ensure_json_commit_listener()

        if normalized == "json":
            load_json_database(new_engine, settings.JSON_DB_PATH)

        if old_engine is not None and old_engine is not new_engine:
            try:
                old_engine.dispose()
            except Exception:
                pass

        return new_engine


def get_db() -> Generator[Session, None, None]:
    """Dependency that provides a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
