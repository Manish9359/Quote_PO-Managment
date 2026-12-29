"""
Project & Sales Order (SO) workspace tracking models.
Persists all user-created/selected projects & SOs and logs every user login session per project.
"""
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import String, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, UUIDMixin, TimestampMixin


class ProjectWorkspace(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "project_workspaces"

    project_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    so_number: Mapped[Optional[str]] = mapped_column(String(100), index=True, nullable=True)
    project_location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_by_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    created_by_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    sessions: Mapped[list["ProjectSessionLog"]] = relationship(
        "ProjectSessionLog", back_populates="project", cascade="all, delete-orphan"
    )


class ProjectSessionLog(Base, UUIDMixin):
    __tablename__ = "project_session_logs"

    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("project_workspaces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_name: Mapped[str] = mapped_column(String(255), nullable=False)
    so_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    project_location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    user_name: Mapped[str] = mapped_column(String(255), nullable=False)
    user_email: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    user_role: Mapped[str] = mapped_column(String(50), default="user", nullable=False)
    login_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    project: Mapped["ProjectWorkspace"] = relationship("ProjectWorkspace", back_populates="sessions")
