"""
Database-agnostic backup and restore service using SQLAlchemy metadata reflection.
Works across SQLite, PostgreSQL, MySQL, and any SQLAlchemy-supported database backend.
"""
from datetime import datetime, date, timezone
from decimal import Decimal
from typing import Any, Dict, List, Set
from sqlalchemy import DateTime, Date, Numeric, Integer, Boolean, delete, select, text
from sqlalchemy.orm import Session

from app.db.base import Base

# Transient / meta tables excluded from full-backup overwrite so active sessions
# and backup audit records are preserved across restores.
EXCLUDED_TABLES: Set[str] = {"user_sessions", "system_backups"}


def _serialize_value(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.isoformat()
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, Decimal):
        return str(val)
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="replace")
    return val


def _coerce_column_value(col, val: Any) -> Any:
    if val is None:
        return None
    col_type = col.type
    if isinstance(col_type, DateTime):
        if isinstance(val, datetime):
            return val
        if isinstance(val, str):
            try:
                return datetime.fromisoformat(val.replace("Z", "+00:00"))
            except ValueError:
                return None
    elif isinstance(col_type, Date):
        if isinstance(val, date) and not isinstance(val, datetime):
            return val
        if isinstance(val, str):
            try:
                return date.fromisoformat(val[:10])
            except ValueError:
                return None
    elif isinstance(col_type, Numeric):
        if isinstance(val, Decimal):
            return val
        try:
            return Decimal(str(val))
        except Exception:
            return None
    elif isinstance(col_type, Boolean):
        if isinstance(val, bool):
            return val
        if isinstance(val, (int, float)):
            return bool(val)
        if isinstance(val, str):
            return val.strip().lower() in ("true", "1", "yes")
    elif isinstance(col_type, Integer):
        try:
            return int(val)
        except (TypeError, ValueError):
            return None
    return val


class DbBackupService:
    """SQLAlchemy-based full database export and restore (SQLite / JSON / PostgreSQL)."""

    @staticmethod
    def export_full_backup(db: Session, include_transient: bool = False) -> Dict[str, Any]:
        dialect_name = db.bind.dialect.name if db.bind is not None else "unknown"
        tables_data: Dict[str, List[Dict[str, Any]]] = {}
        total_rows = 0

        for table in Base.metadata.sorted_tables:
            if not include_transient and table.name in EXCLUDED_TABLES:
                continue
            rows = db.execute(select(table)).mappings().all()
            serialized_rows = [
                {col.name: _serialize_value(row[col.name]) for col in table.columns}
                for row in rows
            ]
            tables_data[table.name] = serialized_rows
            total_rows += len(serialized_rows)

        return {
            "format": "qin-sql-backup",
            "schema_version": 2,
            "dialect": dialect_name,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "total_rows": total_rows,
            "tables": tables_data,
        }

    @staticmethod
    def _sync_postgres_sequences(db: Session, tables: List[Any]) -> None:
        if db.bind is None or db.bind.dialect.name != "postgresql":
            return
        for table in tables:
            for pk_col in table.primary_key.columns:
                if isinstance(pk_col.type, Integer):
                    try:
                        db.execute(
                            text(
                                f"SELECT setval(pg_get_serial_sequence('{table.name}', '{pk_col.name}'), "
                                f"COALESCE((SELECT MAX({pk_col.name}) FROM {table.name}), 1), true)"
                            )
                        )
                    except Exception:
                        pass

    @staticmethod
    def restore_full_backup(
        db: Session,
        backup_payload: Dict[str, Any],
        include_transient: bool = False,
    ) -> int:
        tables_dict = backup_payload.get("tables")
        if not isinstance(tables_dict, dict):
            raise ValueError("Invalid SQL backup payload: missing 'tables' dictionary.")

        sorted_tables = [
            t for t in Base.metadata.sorted_tables
            if include_transient or t.name not in EXCLUDED_TABLES
        ]
        target_tables = [t for t in sorted_tables if t.name in tables_dict and isinstance(tables_dict[t.name], list)]
        if not target_tables:
            raise ValueError("Backup contains no matching database tables.")

        total_restored = 0
        try:
            # Clear target tables in reverse foreign-key dependency order
            for table in reversed(target_tables):
                db.execute(delete(table))

            # Insert rows in forward foreign-key dependency order
            for table in target_tables:
                raw_rows = tables_dict.get(table.name) or []
                if not raw_rows:
                    continue
                col_map = {col.name: col for col in table.columns}
                prepared_rows = []
                for raw_row in raw_rows:
                    if not isinstance(raw_row, dict):
                        continue
                    row_obj = {
                        col_name: _coerce_column_value(col_map[col_name], raw_row.get(col_name))
                        for col_name in col_map
                        if col_name in raw_row
                    }
                    if row_obj:
                        prepared_rows.append(row_obj)
                if prepared_rows:
                    db.execute(table.insert(), prepared_rows)
                    total_restored += len(prepared_rows)

            DbBackupService._sync_postgres_sequences(db, target_tables)
            db.commit()
            return total_restored
        except Exception:
            db.rollback()
            raise
