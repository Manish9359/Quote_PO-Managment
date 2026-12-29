"""
Dashboard metrics and aggregate analytics routes.
"""
from typing import Dict, Any, List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.api.dependencies import get_db, require_permission
from app.models.quotation import Quotation, Vendor
from app.models.document import Document, DocumentBatch
from app.models.user import User
from app.core.permissions import AppPermission

router = APIRouter(prefix="/dashboard", tags=["Dashboard Aggregates"])


@router.get("/stats")
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DASHBOARD_VIEW)),
):
    """
    Provide aggregated dashboard metrics:
    total quotations, active vendors, instrument count, pending OCR approvals,
    recent batches, and vendor distributions.
    """
    total_quotes = db.execute(
        select(func.count(Quotation.id)).where(Quotation.is_archived.is_(False))
    ).scalar() or 0

    total_vendors = db.execute(
        select(func.count(Vendor.id))
    ).scalar() or 0

    total_instruments = db.execute(
        select(func.count(func.distinct(Quotation.instrument_type))).where(
            Quotation.is_archived.is_(False),
            Quotation.instrument_type.isnot(None),
        )
    ).scalar() or 0

    pending_approvals = db.execute(
        select(func.count(Document.id)).where(Document.processing_status == "review_pending")
    ).scalar() or 0

    # Top 5 vendors
    top_vendors_query = (
        select(Vendor.name, func.count(Quotation.id).label("quote_count"))
        .join(Quotation, Quotation.vendor_id == Vendor.id)
        .where(Quotation.is_archived.is_(False))
        .group_by(Vendor.name)
        .order_by(func.count(Quotation.id).desc())
        .limit(5)
    )
    top_vendors = [
        {"vendor_name": r[0], "quote_count": r[1]}
        for r in db.execute(top_vendors_query).all()
    ]

    # Currency breakdown
    currency_query = (
        select(Quotation.currency, func.count(Quotation.id))
        .where(Quotation.is_archived.is_(False))
        .group_by(Quotation.currency)
    )
    currencies = [
        {"currency": r[0], "count": r[1]}
        for r in db.execute(currency_query).all()
    ]

    # Recent 5 import batches
    recent_batches = db.execute(
        select(DocumentBatch).order_by(DocumentBatch.created_at.desc()).limit(5)
    ).scalars().all()

    return {
        "total_quotations": total_quotes,
        "total_vendors": total_vendors,
        "total_instruments": total_instruments,
        "pending_approvals": pending_approvals,
        "top_vendors": top_vendors,
        "currencies": currencies,
        "recent_batches": [
            {
                "id": b.id,
                "name": b.batch_name,
                "status": b.status,
                "total_files": b.total_files,
                "processed_files": b.processed_files,
                "created_at": b.created_at.isoformat() if b.created_at else None,
            }
            for b in recent_batches
        ],
    }
