"""
Clean database schema initialization & structural metadata bootstrap.
Creates tables and default search filter definitions without any hardcoded users or test data.
"""
from sqlalchemy.orm import Session
from sqlalchemy.engine import Engine

from app.core.logging import logger
from app.db.base import Base
import app.models  # noqa: F401
from app.models.configuration import SearchFilterDefinition, SystemSetting
from app.models.quotation import migrate_vendor_tables
from app.models.document import migrate_document_tables


def initialize_database_schema(target_engine: Engine, db: Session) -> dict:
    """
    Create all database tables, run idempotent schema migrations,
    and seed structural search-filter metadata if empty (no test/sample data).
    """
    Base.metadata.create_all(bind=target_engine)
    try:
        migrate_vendor_tables(target_engine)
        migrate_document_tables(target_engine)
    except Exception as e:
        logger.warning(f"Non-fatal table migration warning: {e}")

    filters_seeded = 0
    if db.query(SearchFilterDefinition).count() == 0:
        default_filters = [
            SearchFilterDefinition(
                field_name="vendor_name",
                display_label="Vendor / Manufacturer",
                filter_type="text",
                allowed_operators=["equals", "contains", "in"],
                default_operator="contains",
                display_order=1,
            ),
            SearchFilterDefinition(
                field_name="instrument_type",
                display_label="Instrument Type",
                filter_type="select",
                allowed_operators=["equals", "in"],
                default_operator="equals",
                display_order=2,
            ),
            SearchFilterDefinition(
                field_name="currency",
                display_label="Currency",
                filter_type="select",
                allowed_operators=["equals", "in"],
                default_operator="equals",
                display_order=3,
            ),
            SearchFilterDefinition(
                field_name="unit_price",
                display_label="Unit Price",
                filter_type="numeric",
                allowed_operators=["equals", "greater_than", "less_than", "between"],
                default_operator="between",
                display_order=4,
            ),
            SearchFilterDefinition(
                field_name="quotation_date",
                display_label="Quotation Date",
                filter_type="date",
                allowed_operators=["equals", "between", "greater_than", "less_than"],
                default_operator="between",
                display_order=5,
            ),
        ]
        db.add_all(default_filters)
        db.commit()
        filters_seeded = len(default_filters)

    if db.query(SystemSetting).filter(SystemSetting.key == "companyName").count() == 0:
        db.add(
            SystemSetting(
                key="companyName",
                value="Quotation Intelligence System",
                category="branding",
                is_public=True,
            )
        )
        db.commit()

    return {"filtersSeeded": filters_seeded}
