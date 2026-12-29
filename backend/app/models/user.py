from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin, UUIDMixin, SafeJSON
from app.core.permissions import get_default_permissions_for_role


class User(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "users"

    username: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    designation: Mapped[str] = mapped_column(String(255), default="Engineering Specialist", nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="Standard User", nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    salt: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    force_change: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Granular RBAC permissions list / dict
    permissions: Mapped[Any] = mapped_column(
        SafeJSON,
        default=lambda: get_default_permissions_for_role("user"),
        nullable=True,
    )

    user_metadata: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    # Active project context state
    project_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    project_location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    contact_person: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    reference_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    sessions: Mapped[List["UserSession"]] = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")

    @property
    def full_name(self) -> str:
        return self.name

    @full_name.setter
    def full_name(self, val: str):
        self.name = val

    @property
    def password_hash(self) -> str:
        return self.hashed_password

    @password_hash.setter
    def password_hash(self, val: str):
        self.hashed_password = val


class UserSession(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "user_sessions"

    session_token: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    user: Mapped["User"] = relationship("User", back_populates="sessions")
