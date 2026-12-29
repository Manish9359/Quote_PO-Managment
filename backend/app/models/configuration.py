"""
Configuration database models for system settings, custom fields,
search filter definitions, and saved searches.
"""
from typing import Optional, List, Dict, Any
from sqlalchemy import String, Boolean, Integer, Float, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base, TimestampMixin, UUIDMixin, SafeJSON


class SystemSetting(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    value: Mapped[Any] = mapped_column(SafeJSON, nullable=True)
    category: Mapped[str] = mapped_column(String(50), default="general", nullable=False)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class CustomFieldDefinition(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "custom_field_definitions"

    entity_type: Mapped[str] = mapped_column(String(50), default="quotation", nullable=False)
    field_key: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    display_label: Mapped[str] = mapped_column(String(255), nullable=False)
    data_type: Mapped[str] = mapped_column(String(50), default="text", nullable=False)  # text, decimal, integer, boolean, date, single-select, multi-select
    is_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_searchable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_filterable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    default_value: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    select_choices: Mapped[Optional[List[str]]] = mapped_column(SafeJSON, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class SearchFilterDefinition(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "search_filter_definitions"

    field_name: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    display_label: Mapped[str] = mapped_column(String(255), nullable=False)
    filter_type: Mapped[str] = mapped_column(String(50), default="text", nullable=False)  # text, select, numeric, date, range
    allowed_operators: Mapped[Optional[List[str]]] = mapped_column(SafeJSON, nullable=True)
    default_operator: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    options: Mapped[Optional[List[str]]] = mapped_column(SafeJSON, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class SavedSearch(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "saved_searches"

    user_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    user_email: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    filters: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)
    columns: Mapped[Optional[List[str]]] = mapped_column(SafeJSON, nullable=True)
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
