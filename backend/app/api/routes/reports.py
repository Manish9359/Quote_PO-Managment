"""
Reporting and export API routes.
"""
from typing import Optional, List
from datetime import datetime
from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission
from app.models.quotation import Quotation
from app.models.user import User
from app.services.export_service import ExportService
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


@router.get("/export/excel")
def export_excel_report(
    currency: Optional[str] = Query(None),
    instrument_type: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=5000),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.REPORTS_EXPORT)),
):
    """
    Export quotations, engineering specifications, and line items
    as a formatted multi-sheet Excel workbook with formula injection protection.
    """
    stmt = select(Quotation).where(Quotation.is_archived.is_(False))
    if currency:
        stmt = stmt.where(Quotation.currency == currency)
    if instrument_type:
        stmt = stmt.where(Quotation.instrument_type == instrument_type)

    stmt = stmt.order_by(Quotation.quotation_date.desc()).limit(limit)
    quotations = db.execute(stmt).scalars().unique().all()

    buffer = ExportService.generate_excel_workbook(
        quotations=quotations,
        title="Quotation Intelligence System (QIN) - Master Report",
        generated_by=current_user.full_name or current_user.username,
    )

    filename = f"qin_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="EXPORT_EXCEL",
        entity_type="REPORT",
        entity_id=filename,
        details={"records_exported": len(quotations), "currency": currency},
    )

    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/export/csv")
def export_csv_report(
    currency: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=5000),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.REPORTS_EXPORT)),
):
    """
    Export quotations as sanitized CSV text.
    """
    stmt = select(Quotation).where(Quotation.is_archived.is_(False))
    if currency:
        stmt = stmt.where(Quotation.currency == currency)

    stmt = stmt.order_by(Quotation.quotation_date.desc()).limit(limit)
    quotations = db.execute(stmt).scalars().unique().all()

    csv_data = ExportService.generate_csv(quotations)
    filename = f"qin_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="EXPORT_CSV",
        entity_type="REPORT",
        entity_id=filename,
        details={"records_exported": len(quotations)},
    )

    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
