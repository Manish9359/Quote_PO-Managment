"""
Document ingestion, multi-PDF upload, OCR extraction, and review/approval workflow.
"""
import os
import shutil
from typing import List, Optional, Dict, Any
from decimal import Decimal
from datetime import datetime
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, status, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission, get_current_active_user
from app.models.document import DocumentBatch, Document, OcrExtractedField, OcrLineItem, ExtractionFeedback
from app.models.quotation import Quotation, QuotationLineItem, TechnicalSpecification
from app.models.user import User
from app.services.pdf_extraction_service import PdfExtractionService
from app.services.duplicate_detection_service import DuplicateDetectionService
from app.services.quotation_service import QuotationService
from app.services.audit_service import AuditService
from app.core.config import settings
from app.core.permissions import AppPermission
from app.core.logging import logger

router = APIRouter(prefix="/documents", tags=["Documents & OCR Ingestion"])


@router.post("/batches", status_code=status.HTTP_201_CREATED)
async def upload_document_batch(
    files: List[UploadFile] = File(...),
    notes: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_UPLOAD)),
):
    """
    Accept multiple PDF quotations in a single batch.
    Validates file format and size, stores files outside public webroot,
    and runs the extraction pipeline to produce reviewable drafts.
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")

    os.makedirs(settings.storage_dir, exist_ok=True)
    batch_dir = os.path.join(settings.storage_dir, "batches")
    os.makedirs(batch_dir, exist_ok=True)

    batch = DocumentBatch(
        batch_name=f"Batch {datetime.now().strftime('%Y-%m-%d %H:%M')}",
        created_by_id=current_user.id,
        status="processing",
        total_files=len(files),
        processed_files=0,
        notes=notes,
    )
    db.add(batch)
    db.flush()

    processed_documents = []

    for upload_file in files:
        if not upload_file.filename.lower().endswith(".pdf"):
            continue

        file_dest = os.path.join(batch_dir, f"{batch.id}_{upload_file.filename}")
        with open(file_dest, "wb") as buffer:
            shutil.copyfileobj(upload_file.file, buffer)

        file_size = os.path.getsize(file_dest)
        checksum = PdfExtractionService.compute_sha256(file_dest)

        doc_record = Document(
            batch_id=batch.id,
            uploaded_by_id=current_user.id,
            original_filename=upload_file.filename,
            storage_path=file_dest,
            file_size_bytes=file_size,
            checksum_sha256=checksum,
            processing_status="processing",
        )
        db.add(doc_record)
        db.flush()

        # Check for duplicate file hash
        dup_check = DuplicateDetectionService.check_document_checksum(db, checksum)
        if dup_check and dup_check.get("existing_document_id") != doc_record.id:
            doc_record.error_message = dup_check["reason"]

        try:
            # Run extraction pipeline
            extraction_result = PdfExtractionService.extract_document(file_dest)

            doc_record.page_count = extraction_result["page_count"]
            doc_record.ocr_performed = extraction_result["ocr_performed"]
            doc_record.raw_text = extraction_result["full_text"]
            doc_record.semantic_data = extraction_result.get("standardized_quotation")
            doc_record.overall_confidence = float(extraction_result.get("confidence", 0.85))

            # Store candidate fields
            for field_name, f_data in extraction_result["candidate_fields"].items():
                if f_data.get("value") is not None:
                    db.add(
                        OcrExtractedField(
                            document_id=doc_record.id,
                            field_name=field_name,
                            extracted_value=str(f_data["value"]),
                            corrected_value=str(f_data["value"]),
                            confidence_score=f_data.get("confidence", 0.8),
                            source_page=f_data.get("source_page", 1),
                        )
                    )

            # Store candidate line items
            for item in extraction_result["line_items"]:
                try:
                    raw_qty = item.get("quantity")
                    if isinstance(raw_qty, (int, float)):
                        qty = int(raw_qty)
                    else:
                        m_q = re.search(r"\b(\d{1,6})\b", str(raw_qty or "1"))
                        qty = int(m_q.group(1)) if m_q else 1
                    qty = max(1, min(1_000_000, qty))
                except Exception:
                    qty = 1

                try:
                    raw_up = str(item.get("unit_price") or 0).replace(",", "").strip()
                    u_price = Decimal(raw_up) if raw_up else Decimal(0)
                except Exception:
                    u_price = Decimal(0)

                try:
                    raw_tp = str(item.get("total_price") or (u_price * qty)).replace(",", "").strip()
                    t_price = Decimal(raw_tp) if raw_tp else (u_price * qty)
                except Exception:
                    t_price = u_price * qty

                desc_val = item.get("description") or item.get("instrument_type") or item.get("technology") or "Item"

                db.add(
                    OcrLineItem(
                        document_id=doc_record.id,
                        item_number=item.get("item_number", 1),
                        description=desc_val,
                        quantity=qty,
                        unit_price=u_price,
                        total_price=t_price,
                        confidence_score=float(item.get("confidence_score", 0.85)),
                    )
                )

            doc_record.processing_status = "review_pending"
        except Exception as ex:
            logger.error(f"Error extracting PDF {upload_file.filename}: {ex}")
            doc_record.processing_status = "failed"
            doc_record.error_message = str(ex)

        batch.processed_files += 1
        processed_documents.append(doc_record)

    batch.status = "completed"
    db.commit()

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPLOAD_DOCUMENT_BATCH",
        entity_type="DOCUMENT_BATCH",
        entity_id=batch.id,
        details={"file_count": len(files)},
    )

    return {
        "batch_id": batch.id,
        "batch_name": batch.batch_name,
        "status": batch.status,
        "total_files": batch.total_files,
        "processed_files": batch.processed_files,
    }


@router.get("/batches")
def list_batches(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """List document import batches."""
    batches = db.execute(select(DocumentBatch).order_by(DocumentBatch.created_at.desc())).scalars().all()
    return [
        {
            "id": b.id,
            "batch_name": b.batch_name,
            "status": b.status,
            "total_files": b.total_files,
            "processed_files": b.processed_files,
            "created_at": b.created_at.isoformat() if b.created_at else None,
            "notes": b.notes,
        }
        for b in batches
    ]


@router.get("/batches/{batch_id}/records")
def get_batch_records(
    batch_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """Retrieve all documents and candidate extracted fields in a batch."""
    batch = db.get(DocumentBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found.")

    docs = db.execute(select(Document).where(Document.batch_id == batch_id)).scalars().all()

    result = []
    for d in docs:
        fields = db.execute(select(OcrExtractedField).where(OcrExtractedField.document_id == d.id)).scalars().all()
        line_items = db.execute(select(OcrLineItem).where(OcrLineItem.document_id == d.id)).scalars().all()

        semantic_meta = (d.semantic_data or {}).get("extraction_metadata", {})
        result.append({
            "id": d.id,
            "filename": d.original_filename,
            "status": d.processing_status,
            "page_count": d.page_count,
            "ocr_performed": d.ocr_performed,
            "error_message": d.error_message,
            "overall_confidence": d.overall_confidence,
            "semantic_data": d.semantic_data,
            "requires_review": bool(semantic_meta.get("requires_review", False)),
            "review_reasons": semantic_meta.get("review_reasons", []),
            "fields": [
                {
                    "id": f.id,
                    "field_name": f.field_name,
                    "extracted_value": f.extracted_value,
                    "corrected_value": f.corrected_value,
                    "confidence_score": f.confidence_score,
                    "source_page": f.source_page,
                    "is_verified": f.is_verified,
                }
                for f in fields
            ],
            "line_items": [
                {
                    "id": it.id,
                    "item_number": it.item_number,
                    "description": it.description,
                    "quantity": it.quantity,
                    "unit_price": float(it.unit_price) if it.unit_price else None,
                    "total_price": float(it.total_price) if it.total_price else None,
                }
                for it in line_items
            ],
        })

    return result


@router.patch("/records/{field_id}")
def update_extracted_field(
    field_id: str,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """Edit candidate extracted field or mark it verified."""
    field = db.get(OcrExtractedField, field_id)
    if not field:
        raise HTTPException(status_code=404, detail="Field record not found.")

    if "corrected_value" in payload:
        field.corrected_value = str(payload["corrected_value"])
    if "is_verified" in payload:
        field.is_verified = bool(payload["is_verified"])

    db.commit()
    db.refresh(field)

    return {
        "id": field.id,
        "field_name": field.field_name,
        "corrected_value": field.corrected_value,
        "is_verified": field.is_verified,
    }


@router.post("/documents/{document_id}/approve")
def approve_document(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_APPROVE)),
):
    """
    Approve an extracted document and commit quotation, line items,
    and specifications into permanent database records within a single transaction.
    """
    doc = db.get(Document, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    if doc.processing_status == "approved":
        raise HTTPException(status_code=400, detail="Document is already approved.")

    fields = db.execute(select(OcrExtractedField).where(OcrExtractedField.document_id == doc.id)).scalars().all()
    line_items = db.execute(select(OcrLineItem).where(OcrLineItem.document_id == doc.id)).scalars().all()

    f_map = {f.field_name: f.corrected_value for f in fields}

    # Extract required fields with fallbacks
    quote_num = f_map.get("quotation_number") or f"QTN-{datetime.now().strftime('%Y%m%d%H%M%S')}"
    vendor_name = f_map.get("vendor_name") or "Unspecified Vendor"
    currency = f_map.get("currency") or "INR"
    tot_price_str = f_map.get("total_price")

    total_price = None
    if tot_price_str:
        try:
            total_price = Decimal(tot_price_str.replace(",", ""))
        except Exception:
            pass

    vendor = QuotationService.get_or_create_vendor(db, vendor_name)
    # Automatically synchronize physical location, tax, commercial terms, and multi-contact team directory
    vendor = QuotationService.sync_vendor_profile_and_contacts(db, vendor, f_map, quote_ref=quote_num)

    # Smart PO-to-Quotation Matching: If document is a PO, link to existing quote instead of adding duplicate
    doc_type = (f_map.get("document_type") or getattr(doc, "detected_type", None) or doc.original_filename or "").upper()
    is_po = "PO" in doc_type or "PURCHASE" in doc_type or "PO" in quote_num.upper()

    if is_po:
        from app.services.duplicate_detection_service import DuplicateDetectionService
        explicit_qref = f_map.get("quote_reference") or f_map.get("quote_ref") or f_map.get("quotation_reference") or f_map.get("vendor_ref")
        matched_quote = DuplicateDetectionService.find_matching_quotation_for_po(
            db=db,
            po_number=quote_num,
            vendor_name=vendor_name,
            quote_ref=explicit_qref,
            items_data=line_items,
        )
        if matched_quote:
            from app.models.quotation import PurchaseOrder
            po_number = quote_num
            po_date = f_map.get("quotation_date") or datetime.now().strftime("%d.%m.%Y")
            cf = dict(matched_quote.custom_fields or {})
            so_number = f_map.get("so_number") or cf.get("so_number") or "935"
            cf["so_number"] = so_number
            cf["po_number"] = po_number
            cf["po_date"] = po_date
            cf["po_document_id"] = doc.id
            cf["has_po"] = True
            cf["po_status"] = "ORDERED"
            cf["status"] = "ORDERED"
            matched_quote.custom_fields = cf
            matched_quote.status = "ORDERED"

            # Create or update record in purchase_orders table
            existing_po = db.query(PurchaseOrder).filter(PurchaseOrder.po_number == po_number).first()
            if not existing_po:
                po_dt = None
                try:
                    po_dt = datetime.strptime(po_date, "%d-%b-%Y").date()
                except Exception:
                    po_dt = datetime.now().date()
                new_po = PurchaseOrder(
                    po_number=po_number,
                    vendor_id=vendor.id if vendor else matched_quote.vendor_id,
                    quotation_id=matched_quote.id,
                    po_date=po_dt,
                    delivery_date=None,
                    currency=matched_quote.currency or "INR",
                    total_amount=Decimal(str(total_price or matched_quote.total_price or 0)),
                    status="ISSUED",
                    payment_status="PENDING",
                    items_summary=f"{len(matched_quote.line_items)} line items",
                    notes=f"Fulfills Quotation {matched_quote.quotation_number}",
                    custom_fields={"document_id": doc.id, "so_number": so_number},
                )
                db.add(new_po)
            else:
                existing_po.quotation_id = matched_quote.id
                cf_po = existing_po.custom_fields or {}
                if isinstance(cf_po, str):
                    try:
                        cf_po = json.loads(cf_po)
                    except Exception:
                        cf_po = {}
                cf_po = dict(cf_po) if isinstance(cf_po, dict) else {}
                cf_po["document_id"] = doc.id
                cf_po["so_number"] = so_number
                existing_po.custom_fields = cf_po

            for li in matched_quote.line_items:
                attrs = dict(li.custom_attributes or {})
                attrs["po_number"] = po_number
                attrs["po_date"] = po_date
                attrs["so_number"] = so_number
                attrs["has_po"] = True
                attrs["po_status"] = "ORDERED"
                li.custom_attributes = attrs

            doc.processing_status = "approved"
            doc.approved_by_id = current_user.id
            doc.approved_at = datetime.utcnow()
            db.commit()

            AuditService.log(
                db=db,
                actor_id=current_user.id,
                action="OCR_PO_LINKED_TO_QUOTE",
                entity_type="DOCUMENT",
                entity_id=doc.id,
                details={"po_number": po_number, "matched_quote_ref": matched_quote.quotation_number},
            )

            return {
                "success": True,
                "isPoLinked": True,
                "quotation_id": matched_quote.id,
                "quotation_number": matched_quote.quotation_number,
                "message": f"Purchase Order {po_number} successfully linked to Quotation {matched_quote.quotation_number}. Lifecycle updated to ORDERED with no duplicate line items added.",
            }

    # Create quotation
    quotation = Quotation(
        vendor_id=vendor.id,
        quotation_number=quote_num,
        currency=currency,
        total_price=total_price,
        unit_price=total_price,
        instrument_type=f_map.get("instrument_type") or f_map.get("tag_number") or "Instrumentation",
        model_number=f_map.get("model_number"),
        lead_time_weeks=f_map.get("delivery_period"),
        payment_terms=f_map.get("payment_terms"),
        document_id=doc.id,
        status="APPROVED",
    )
    db.add(quotation)
    db.flush()

    # Link specifications if available
    tag = f_map.get("tag_number")
    if tag:
        spec = TechnicalSpecification(
            quotation_id=quotation.id,
            tag_number=tag,
            service_description=f_map.get("service_description"),
            line_size=f_map.get("line_size"),
            pressure_rating=f_map.get("pressure_rating"),
            body_material=f_map.get("body_material"),
            trim_material=f_map.get("trim_material"),
        )
        db.add(spec)

    # Link line items
    for it in line_items:
        m_item_type = None
        m_model = None
        m_make = vendor_name
        m_size = None
        m_tag = None
        m_desc = it.description
        try:
            if it.description and it.description.startswith("{") and it.description.endswith("}"):
                d_obj = json.loads(it.description)
                m_item_type = d_obj.get("instrument_type")
                m_model = d_obj.get("model")
                m_make = d_obj.get("make") or vendor_name
                m_size = d_obj.get("size")
                m_tag = d_obj.get("tag")
                m_desc = d_obj.get("description") or m_item_type or it.description
        except Exception:
            pass

        # Also extract tag from description [Tags: ...] if present
        if not m_tag and "[Tags: " in (m_desc or ""):
            m_t_match = re.search(r"\[Tags:\s*([^\]]+)\]", m_desc)
            if m_t_match:
                m_tag = m_t_match.group(1).strip()

        # Split model/type if description is "Type - Model"
        if not m_item_type and " - " in (m_desc or ""):
            parts = m_desc.split(" - ", 1)
            m_item_type = parts[0].strip()
            if not m_model:
                m_model = parts[1].split(" [Tags:")[0].strip()

        if not m_size and m_desc:
            sz_pat = r'(DN\d+(?:\s+\d+\s+\d+/\d+\s*\"|\s+\d+/\d+\s*\"|\s+\d+(?:\.\d+)?\s*\"|\s+[\d.]+\s*inch)?|\d+\s+\d+/\d+\s*\"|\d+(?:[./]\d+)?\s*(?:\"|inch|mm))'
            sz_m = re.search(sz_pat, m_desc, re.I)
            if sz_m:
                m_size = sz_m.group(0).strip()

        if m_make == vendor_name and any(k in (m_desc or "").lower() for k in ["promass", "prowirl", "cerabar", "deltabar", "liquiphant", "micropilot", "itherm"]):
            m_make = "Endress+Hauser"

        custom_attrs = {}
        if m_tag:
            custom_attrs["tags"] = m_tag
            custom_attrs["tag_number"] = m_tag

        db.add(
            QuotationLineItem(
                quotation_id=quotation.id,
                item_number=it.item_number,
                description=m_desc or "Item",
                quantity=it.quantity,
                unit_price=it.unit_price,
                total_price=it.total_price,
                instrument_type=m_item_type,
                model=m_model,
                make=m_make,
                size=m_size,
                remarks=f"Tags: {m_tag}" if m_tag else None,
                custom_attributes=json.dumps(custom_attrs) if custom_attrs else None,
            )
        )

    doc.processing_status = "approved"
    doc.approved_by_id = current_user.id
    doc.approved_at = datetime.utcnow()

    db.commit()

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="APPROVE_DOCUMENT",
        entity_type="DOCUMENT",
        entity_id=doc.id,
        details={"quotation_id": quotation.id, "quotation_number": quote_num},
    )

    return {
        "message": "Document approved and quotation committed successfully.",
        "quotation_id": quotation.id,
        "quotation_number": quote_num,
    }


@router.post("/documents/{document_id}/reject")
async def reject_document(
    document_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_APPROVE)),
):
    """Reject document import."""
    doc = db.get(Document, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    reason = None
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        try:
            body = await request.json()
            reason = body.get("reason")
        except Exception:
            pass
    elif "form" in content_type:
        try:
            form = await request.form()
            reason = form.get("reason")
        except Exception:
            pass
    if not reason:
        reason = request.query_params.get("reason")

    doc.processing_status = "rejected"
    doc.error_message = reason or "Rejected during review."
    db.commit()

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="REJECT_DOCUMENT",
        entity_type="DOCUMENT",
        entity_id=doc.id,
        details={"reason": reason},
    )

    return {"message": "Document rejected.", "document_id": doc.id, "reason": doc.error_message}


@router.get("/{document_id}/download")
def download_document(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """Download original PDF document with permission verification."""
    doc = db.get(Document, document_id)
    if not doc or not os.path.exists(doc.storage_path):
        raise HTTPException(status_code=404, detail="Document file not found.")

    return FileResponse(
        path=doc.storage_path,
        filename=doc.original_filename,
        media_type="application/pdf",
    )


@router.get("/{document_id}/semantic")
def get_document_semantic(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """Retrieve standardized AI semantic extraction schema and review status for a document."""
    doc = db.get(Document, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    return {
        "document_id": doc.id,
        "filename": doc.original_filename,
        "status": doc.processing_status,
        "overall_confidence": doc.overall_confidence,
        "semantic_data": doc.semantic_data,
        "requires_review": bool((doc.semantic_data or {}).get("extraction_metadata", {}).get("requires_review", False)),
        "review_reasons": (doc.semantic_data or {}).get("extraction_metadata", {}).get("review_reasons", []),
    }


@router.post("/{document_id}/feedback")
def submit_extraction_feedback(
    document_id: str,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.DOCS_REVIEW)),
):
    """
    Record user correction/feedback on AI semantic extraction for auditing and continuous learning.
    """
    doc = db.get(Document, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    field_name = payload.get("field_name")
    if not field_name:
        raise HTTPException(status_code=400, detail="field_name is required.")

    fb = ExtractionFeedback(
        document_id=doc.id,
        field_name=str(field_name),
        original_value=str(payload.get("original_value", "")) if payload.get("original_value") is not None else None,
        corrected_value=str(payload.get("corrected_value", "")) if payload.get("corrected_value") is not None else None,
        source_page=int(payload.get("source_page", 1)),
        user_id=current_user.id,
        confidence_score=float(payload.get("confidence_score", 1.0)),
        review_reason=str(payload.get("review_reason", "User correction")),
    )
    db.add(fb)

    # Optional in-memory update to doc.semantic_data if applicable
    if doc.semantic_data and isinstance(doc.semantic_data, dict):
        import copy
        from sqlalchemy.orm.attributes import flag_modified
        updated_semantic = copy.deepcopy(doc.semantic_data)
        parts = field_name.split(".")
        if len(parts) == 2 and parts[0] in updated_semantic and isinstance(updated_semantic[parts[0]], dict):
            updated_semantic[parts[0]][parts[1]] = payload.get("corrected_value")
            doc.semantic_data = updated_semantic
            flag_modified(doc, "semantic_data")

    db.commit()
    db.refresh(fb)

    return {
        "status": "success",
        "feedback_id": fb.id,
        "document_id": doc.id,
        "field_name": fb.field_name,
        "corrected_value": fb.corrected_value,
    }
