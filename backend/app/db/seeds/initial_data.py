"""
Clean baseline reset & parsing helpers for Quotation Intelligence System (QIN).
No sample/test data is seeded — resets quotation and specification tables to a clean empty state.
"""
from decimal import Decimal
from datetime import datetime, date
from typing import Optional, Any, Dict
from sqlalchemy.orm import Session
from sqlalchemy import delete

from app.models.quotation import Quotation, QuotationLineItem, TechnicalSpecification


def parse_date(date_str: Optional[str]) -> Optional[date]:
    """Parse various date formats from imported/restored records."""
    if not date_str or not isinstance(date_str, str):
        return None
    date_str = date_str.strip()
    formats = [
        "%Y-%m-%d",
        "%d.%m.%Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d %b %Y",
        "%d %B %Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(date_str, fmt).date()
        except ValueError:
            continue
    return None


def parse_decimal(val: Any) -> Optional[Decimal]:
    """Safely parse numbers to Decimal."""
    if val is None or val == "":
        return None
    try:
        clean = str(val).replace(",", "").strip()
        return Decimal(clean)
    except Exception:
        return None


def seed_initial_data(db: Session) -> Dict[str, int]:
    """
    Cleans existing quotation, line item, and specification records for a fresh state.
    Returns zeroed counts (no test/sample data is seeded).
    """
    db.execute(delete(TechnicalSpecification))
    db.execute(delete(QuotationLineItem))
    db.execute(delete(Quotation))
    db.commit()
    return {
        "quotes": 0,
        "line_items": 0,
        "specifications": 0,
    }
