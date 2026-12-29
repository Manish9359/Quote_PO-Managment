"""
Audit logging and backup metadata database models.
"""
from typing import Optional, Dict, Any
from sqlalchemy import String, Text, Integer, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base, TimestampMixin, UUIDMixin, SafeJSON


class AuditEvent(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "audit_events"

    actor_id: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    user_email: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    user_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    entity_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    entity_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    details: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="SUCCESS", nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    extra_metadata: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)


class SystemBackup(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "system_backups"

    backup_base_name: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    record_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_safety_backup: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
