"""
Quotation API routes supporting search, retrieval, creation, updating,
side-by-side comparisons, and backward-compatible data formats.
"""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status, UploadFile, File, Form, Response
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, require_permission, get_current_active_user
from app.models.user import User
from app.schemas.quotation import (
    QuotationResponse,
    QuotationCreateRequest,
    QuotationUpdateRequest,
    QuotationSearchRequest,
    QuotationSearchResponse,
)
from app.services.quotation_service import QuotationService
from app.services.pricing_service import PricingService
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/quotations", tags=["Quotations"])


@router.get("", response_model=QuotationSearchResponse)
def list_quotations(
    search: Optional[str] = Query(None, description="Global search term"),
    vendor_name: Optional[str] = Query(None),
    instrument_type: Optional[str] = Query(None),
    currency: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    sort_by: str = Query("created_at"),
    sort_desc: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_SEARCH)),
):
    """
    List quotations with pagination, sorting, and standard keyword search.
    """
    total, items = QuotationService.search_quotations(
        db=db,
        search_term=search,
        vendor_name=vendor_name,
        instrument_type=instrument_type,
        currency=currency,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_desc=sort_desc,
    )

    response_items = [
        QuotationResponse(
            id=q.id,
            quotation_number=q.quotation_number,
            vendor_id=q.vendor_id,
            vendor_name=q.vendor.name if q.vendor else "Unknown",
            quotation_date=q.quotation_date,
            currency=q.currency,
            unit_price=q.unit_price,
            total_price=q.total_price,
            instrument_type=q.instrument_type,
            model_number=q.model_number,
            lead_time_weeks=q.lead_time_weeks,
            payment_terms=q.payment_terms,
            incoterms=q.incoterms,
            warranty_months=q.warranty_months,
            status=q.status,
            custom_fields=q.custom_fields,
            created_at=q.created_at,
            updated_at=q.updated_at,
        )
        for q in items
    ]

    total_pages = (total + page_size - 1) // page_size if total > 0 else 1

    return QuotationSearchResponse(
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        items=response_items,
    )


@router.post("/search", response_model=QuotationSearchResponse)
def search_quotations(
    payload: QuotationSearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_SEARCH)),
):
    """
    Dynamic schema-aware search engine supporting multi-condition filtering.
    """
    total, items = QuotationService.search_quotations(
        db=db,
        search_term=payload.search_term,
        filters=payload.filters,
        page=payload.page,
        page_size=payload.page_size,
        sort_by=payload.sort_by,
        sort_desc=payload.sort_desc,
    )

    response_items = [
        QuotationResponse(
            id=q.id,
            quotation_number=q.quotation_number,
            vendor_id=q.vendor_id,
            vendor_name=q.vendor.name if q.vendor else "Unknown",
            quotation_date=q.quotation_date,
            currency=q.currency,
            unit_price=q.unit_price,
            total_price=q.total_price,
            instrument_type=q.instrument_type,
            model_number=q.model_number,
            lead_time_weeks=q.lead_time_weeks,
            payment_terms=q.payment_terms,
            incoterms=q.incoterms,
            warranty_months=q.warranty_months,
            status=q.status,
            custom_fields=q.custom_fields,
            created_at=q.created_at,
            updated_at=q.updated_at,
        )
        for q in items
    ]

    total_pages = (total + payload.page_size - 1) // payload.page_size if total > 0 else 1

    return QuotationSearchResponse(
        total=total,
        page=payload.page,
        page_size=payload.page_size,
        total_pages=total_pages,
        items=response_items,
    )


@router.get("/import-template")
def download_import_template():
    """
    Download a formatted Excel (.xlsx) template with sample industrial quotation rows
    and instruction guidance for direct spreadsheet ingestion.
    """
    from app.services.excel_import_service import ExcelImportService
    buf = ExcelImportService.generate_import_template()
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="quotation_import_template.xlsx"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


@router.post("/preview-excel")
async def preview_excel_import(
    file: UploadFile = File(...),
):
    """
    Inspect and preview an uploaded Excel/CSV spreadsheet before importing to the database.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded file missing filename.")

    ext = file.filename.lower().split(".")[-1]
    if ext not in ("xlsx", "xls", "csv"):
        raise HTTPException(status_code=400, detail="Only Excel (.xlsx, .xls) and CSV (.csv) files are supported.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    from app.services.excel_import_service import ExcelImportService
    try:
        preview = ExcelImportService.preview_excel(content, file.filename)
        return preview
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse spreadsheet: {str(e)}")


@router.post("/import-excel")
async def import_excel_data(
    file: UploadFile = File(...),
    mode: str = Form("append"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    Directly import quotation intelligence records, vendors, and line items from an Excel (.xlsx/.xls) or CSV file.
    Supports 'append' (default) and 'replace' modes.
    """
    user_role = str(current_user.role or "").strip().lower()
    perms = current_user.permissions or []
    can_import = user_role in ("admin", "administrator", "purchase") or "documents:upload" in perms or "quotations:edit" in perms
    if not can_import:
        raise HTTPException(status_code=403, detail="Your account lacks permissions to import quotation spreadsheets.")

    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded file missing filename.")

    ext = file.filename.lower().split(".")[-1]
    if ext not in ("xlsx", "xls", "csv"):
        raise HTTPException(status_code=400, detail="Only Excel (.xlsx, .xls) and CSV (.csv) files are supported.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    from app.services.excel_import_service import ExcelImportService
    try:
        records = ExcelImportService.parse_excel_or_csv(content, file.filename)
        result = ExcelImportService.import_to_database(
            db=db,
            records=records,
            mode=mode,
            current_user=current_user,
            source_filename=file.filename,
        )
        return result
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error importing records from Excel: {str(e)}")


@router.get("/{quotation_id}", response_model=QuotationResponse)
def get_quotation(
    quotation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_VIEW_COMMERCIAL)),
):
    """Retrieve full quotation details including specifications and line items."""
    q = QuotationService.get_quotation_by_id(db, quotation_id)
    return QuotationResponse(
        id=q.id,
        quotation_number=q.quotation_number,
        vendor_id=q.vendor_id,
        vendor_name=q.vendor.name if q.vendor else "Unknown",
        quotation_date=q.quotation_date,
        currency=q.currency,
        unit_price=q.unit_price,
        total_price=q.total_price,
        instrument_type=q.instrument_type,
        model_number=q.model_number,
        lead_time_weeks=q.lead_time_weeks,
        payment_terms=q.payment_terms,
        incoterms=q.incoterms,
        warranty_months=q.warranty_months,
        status=q.status,
        custom_fields=q.custom_fields,
        created_at=q.created_at,
        updated_at=q.updated_at,
    )


@router.post("", response_model=QuotationResponse, status_code=status.HTTP_201_CREATED)
def create_quotation(
    payload: QuotationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_EDIT)),
):
    """Create a new quotation record with vendor linkage and specifications."""
    vendor = QuotationService.get_or_create_vendor(db, payload.vendor_name)
    quotation = QuotationService.create_quotation(
        db=db,
        vendor_id=vendor.id,
        quotation_data=payload.model_dump(exclude={"vendor_name", "specifications", "line_items"}),
        specifications_data=[s.model_dump() for s in payload.specifications] if payload.specifications else None,
        line_items_data=[it.model_dump() for it in payload.line_items] if payload.line_items else None,
    )

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="CREATE_QUOTATION",
        entity_type="QUOTATION",
        entity_id=quotation.id,
        details={"quotation_number": quotation.quotation_number, "vendor": payload.vendor_name},
    )

    return get_quotation(quotation.id, db, current_user)


@router.patch("/{quotation_id}", response_model=QuotationResponse)
def update_quotation(
    quotation_id: str,
    payload: QuotationUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_EDIT)),
):
    """Update quotation fields with audit trail."""
    quotation = QuotationService.update_quotation(
        db=db,
        quotation_id=quotation_id,
        update_data=payload.model_dump(exclude_unset=True),
    )

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPDATE_QUOTATION",
        entity_type="QUOTATION",
        entity_id=quotation.id,
        details={"updated_fields": list(payload.model_dump(exclude_unset=True).keys())},
    )

    return get_quotation(quotation.id, db, current_user)


@router.delete("/{quotation_id}")
def archive_quotation(
    quotation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_ARCHIVE)),
):
    """Soft delete / archive quotation record."""
    QuotationService.archive_quotation(db, quotation_id)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="ARCHIVE_QUOTATION",
        entity_type="QUOTATION",
        entity_id=quotation_id,
    )

    return {"message": "Quotation archived successfully."}


@router.post("/compare")
def compare_quotations(
    quotation_ids: List[str],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.PRICING_COMPARE)),
):
    """Side-by-side comparison of selected quotations with currency checks."""
    return PricingService.compare_selected_quotations(db, quotation_ids)

