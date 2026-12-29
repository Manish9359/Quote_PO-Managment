from datetime import datetime, timezone
import uuid
import json
from sqlalchemy import DateTime, String, JSON, Text
from sqlalchemy.types import TypeDecorator
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class SafeJSON(TypeDecorator):
    """
    Robust JSON type decorator that safely deserializes JSON data
    and gracefully falls back to raw string or empty string if value is unquoted,
    empty string, or invalid JSON, completely preventing JSONDecodeError crashes in SQLite.
    Also handles double-encoded JSON strings gracefully.
    """
    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
                if isinstance(parsed, (dict, list)):
                    return value
            except Exception:
                pass
        return json.dumps(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if not isinstance(value, str):
            return value
        val_str = value.strip()
        if not val_str:
            return None
        try:
            parsed = json.loads(val_str)
            while isinstance(parsed, str) and (parsed.startswith("{") or parsed.startswith("[")):
                try:
                    parsed = json.loads(parsed)
                except Exception:
                    break
            return parsed
        except Exception:
            return value


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class UUIDMixin:
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
