"""
Duplicate detection service for quotations and uploaded documents.
Evaluates file hashes, quotation numbers, vendor matches, and line item contents.
"""
from typing import Dict, Any, List, Optional
import difflib
import re
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_

from app.models.document import Document
from app.models.quotation import Quotation, Vendor


class DuplicateDetectionService:
    @staticmethod
    def check_document_checksum(db: Session, checksum_sha256: str, exclude_doc_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        """Check if an identical file hash has already been uploaded."""
        stmt = select(Document).where(Document.checksum_sha256 == checksum_sha256)
        if exclude_doc_id:
            stmt = stmt.where(Document.id != exclude_doc_id)
        existing = db.execute(stmt).scalars().first()
        if existing:
            # Check if linked to an active quotation in central database
            quotation = db.scalar(
                select(Quotation).where(
                    Quotation.document_id == existing.id,
                    Quotation.is_archived.is_(False),
                )
            )
            has_live_quote = quotation is not None
            # If document was previously marked approved but the quotation was deleted / purged,
            # auto-correct the document status back to "extracted" so it can be reviewed and approved!
            if existing.processing_status == "approved" and not has_live_quote:
                existing.processing_status = "extracted"
                existing.approved_at = None
                existing.approved_by_id = None
                db.commit()

            status_desc = existing.processing_status.replace("_", " ").title() if existing.processing_status else "In System"
            reason = f"Identical file '{existing.original_filename}' already exists in the system ({status_desc})"
            if quotation:
                reason += f" as Quotation '{quotation.quotation_number}'."
            else:
                reason += "."

            return {
                "is_duplicate": True,
                "duplicate_type": "EXACT_FILE",
                "reason": reason,
                "existing_document_id": existing.id,
                "original_filename": existing.original_filename,
                "status": existing.processing_status,
                "has_live_quotation": has_live_quote,
                "can_republish": True,
                "uploaded_at": existing.created_at.isoformat() if existing.created_at else None,
                "quotation_id": quotation.id if quotation else None,
                "quotation_number": quotation.quotation_number if quotation else None,
                "vendor_name": quotation.vendor.name if quotation and quotation.vendor else None,
            }
        return None

    @staticmethod
    def check_duplicate_quotation(
        db: Session,
        quotation_number: str,
        vendor_name: Optional[str] = None,
        checksum_sha256: Optional[str] = None,
        exclude_doc_id: Optional[str] = None,
        exclude_quote_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Comprehensive check to determine if a quote is:
        1. EXACT_FILE: Identical PDF file already uploaded.
        2. SAME_QUOTE: Same quotation number from the SAME vendor already exists in DB.
        3. COMPETING_VENDOR: Quotation from a DIFFERENT vendor for identical/competing products (ALLOWED for comparison!).
        4. UNIQUE: New unique quotation.
        """
        # 1. File Checksum Check
        if checksum_sha256:
            stmt = select(Document).where(Document.checksum_sha256 == checksum_sha256)
            if exclude_doc_id:
                stmt = stmt.where(Document.id != exclude_doc_id)
            existing_doc = db.execute(stmt).scalars().first()
            if existing_doc:
                quotation = db.scalar(select(Quotation).where(Quotation.document_id == existing_doc.id))
                return {
                    "is_duplicate": True,
                    "duplicate_type": "EXACT_FILE",
                    "reason": f"Identical file content already uploaded ({existing_doc.original_filename}).",
                    "existing_document_id": existing_doc.id,
                    "existing_quotation_id": quotation.id if quotation else None,
                    "existing_quotation_number": quotation.quotation_number if quotation else None,
                    "vendor_name": quotation.vendor.name if quotation and quotation.vendor else None,
                }

        clean_ref = (quotation_number or "").strip().lower()
        clean_v = (vendor_name or "").strip().lower()

        # Skip generic or uninformative fallback references
        if not clean_ref or clean_ref.startswith("qtn-") and len(clean_ref) <= 12 and not any(c.isalpha() for c in clean_ref[4:]):
            return {"is_duplicate": False, "is_competing_vendor": False}

        # 2. Check existing Quotations in central database
        stmt_q = select(Quotation).where(
            Quotation.is_archived.is_(False),
            func.lower(Quotation.quotation_number) == clean_ref,
        )
        if exclude_quote_id:
            stmt_q = stmt_q.where(Quotation.id != exclude_quote_id)

        matching_quotes = db.execute(stmt_q).scalars().all()
        for q in matching_quotes:
            existing_v = (q.vendor.name or "").strip().lower() if q.vendor else ""
            
            # Check vendor match
            is_same_vendor = False
            if not clean_v or clean_v in ("generic vendor", "vendor / supplier", "unknown"):
                is_same_vendor = True
            elif not existing_v or existing_v in ("generic vendor", "vendor / supplier", "unknown"):
                is_same_vendor = True
            elif clean_v == existing_v or clean_v in existing_v or existing_v in clean_v:
                is_same_vendor = True

            if is_same_vendor:
                return {
                    "is_duplicate": True,
                    "duplicate_type": "SAME_QUOTE_NUMBER",
                    "reason": f"Quotation '{q.quotation_number}' from {q.vendor.name if q.vendor else vendor_name} already exists in the central database.",
                    "existing_quotation_id": q.id,
                    "existing_quotation_number": q.quotation_number,
                    "existing_document_id": q.document_id,
                    "vendor_name": q.vendor.name if q.vendor else vendor_name,
                }
            else:
                # DIFFERENT vendor with same reference or competing quotation -> ALLOW FOR COMPARISON!
                return {
                    "is_duplicate": False,
                    "is_competing_vendor": True,
                    "competing_vendor_name": q.vendor.name if q.vendor else "Another Vendor",
                    "competing_quote_ref": q.quotation_number,
                    "reason": f"Different vendor '{vendor_name}' quoting with reference '{quotation_number}' (Existing quote from {q.vendor.name if q.vendor else 'competitor'}). Permitted for multi-vendor comparison.",
                }

        # 3. Check pending Documents in review queue
        if len(clean_ref) >= 4:
            from app.models.document import OcrExtractedField
            pending_docs = db.execute(
                select(Document)
                .join(OcrExtractedField, OcrExtractedField.document_id == Document.id)
                .where(
                    Document.processing_status == "needs_review",
                    OcrExtractedField.field_name == "quotation_number",
                    func.lower(OcrExtractedField.extracted_value) == clean_ref,
                )
            ).scalars().all()

            for pd in pending_docs:
                if exclude_doc_id and pd.id == exclude_doc_id:
                    continue
                return {
                    "is_duplicate": True,
                    "duplicate_type": "PENDING_IN_QUEUE",
                    "reason": f"Quotation '{quotation_number}' is already pending in the review queue ({pd.original_filename}).",
                    "existing_document_id": pd.id,
                }

        return {"is_duplicate": False, "is_competing_vendor": False}

    @staticmethod
    def find_duplicate_quotations(
        db: Session,
        quotation_number: str,
        vendor_name: Optional[str] = None,
        quotation_date: Optional[str] = None,
        exclude_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Scan database for potential duplicate quotations using reference, vendor, and date signals.
        """
        candidates: List[Dict[str, Any]] = []
        clean_ref = quotation_number.strip().lower()

        # 1. Exact match on quotation_number
        stmt = select(Quotation).where(
            func.lower(Quotation.quotation_number) == clean_ref
        )
        if exclude_id:
            stmt = stmt.where(Quotation.id != exclude_id)

        exact_matches = db.execute(stmt).scalars().all()
        for q in exact_matches:
            v_name = q.vendor.name if q.vendor else "Unknown"
            candidates.append({
                "quotation_id": q.id,
                "quotation_number": q.quotation_number,
                "vendor_name": v_name,
                "quotation_date": q.quotation_date.isoformat() if q.quotation_date else None,
                "match_score": 1.0,
                "reason": "Exact quotation number match",
            })

        if candidates:
            return candidates

        # 2. Fuzzy match on similar quotation numbers (e.g. slight typo or prefix variance)
        all_recent = db.execute(
            select(Quotation).order_by(Quotation.created_at.desc()).limit(200)
        ).scalars().all()

        for q in all_recent:
            if exclude_id and q.id == exclude_id:
                continue
            sim = difflib.SequenceMatcher(None, clean_ref, q.quotation_number.strip().lower()).ratio()
            if sim >= 0.85:
                v_name = q.vendor.name if q.vendor else "Unknown"
                candidates.append({
                    "quotation_id": q.id,
                    "quotation_number": q.quotation_number,
                    "vendor_name": v_name,
                    "quotation_date": q.quotation_date.isoformat() if q.quotation_date else None,
                    "match_score": round(sim, 2),
                    "reason": f"High text similarity ({int(sim * 100)}%) with existing quote number",
                })

        return candidates

    @staticmethod
    def find_matching_quotation_for_po(
        db: Session,
        po_number: str,
        vendor_name: str,
        quote_ref: Optional[str] = None,
        items_data: Optional[List[Any]] = None,
    ) -> Optional[Quotation]:
        """
        Detect if an uploaded Purchase Order corresponds to an existing Quotation in the system.
        If a match is confirmed, the PO should be linked to the Quote rather than adding duplicate line items.
        """
        clean_po = (po_number or "").strip().lower()
        clean_v = (vendor_name or "").strip().lower()
        clean_qref = (quote_ref or "").strip().lower()

        # 1. Direct quote reference match (PO mentions explicit quote number)
        if clean_qref and len(clean_qref) >= 4:
            stmt = select(Quotation).where(
                Quotation.is_archived.is_(False),
                func.lower(Quotation.quotation_number) == clean_qref
            )
            matched = db.execute(stmt).scalars().first()
            if matched:
                return matched

            # Substring / partial match on quotation number
            stmt_sub = select(Quotation).where(
                Quotation.is_archived.is_(False),
                or_(
                    func.lower(Quotation.quotation_number).like(f"%{clean_qref}%"),
                    func.lower(Quotation.quotation_number).like(f"%{clean_qref.replace(' ', '')}%")
                )
            )
            matched_sub = db.execute(stmt_sub).scalars().first()
            if matched_sub:
                return matched_sub

            # Extract any embedded reference number tokens (e.g. 2009437314 from 'QUOTE No 2009437314 & E MAIL DT 27/2/25')
            m_embedded = re.findall(r"\b([0-9]{6,12})\b", clean_qref)
            for emb_token in m_embedded:
                stmt_emb = select(Quotation).where(
                    Quotation.is_archived.is_(False),
                    func.lower(Quotation.quotation_number).like(f"%{emb_token}%")
                )
                matched_emb = db.execute(stmt_emb).scalars().first()
                if matched_emb:
                    return matched_emb

        # 2. Check vendor match with matching items / models
        if clean_v and clean_v not in ("vendor", "vendor / supplier", "unknown"):
            # Find quotations by the same vendor
            vendor_quotes = db.execute(
                select(Quotation)
                .join(Quotation.vendor, isouter=True)
                .where(
                    Quotation.is_archived.is_(False),
                    or_(
                        func.lower(Vendor.name).like(f"%{clean_v[:8]}%"),
                        func.lower(Quotation.quotation_number).like(f"%{clean_v[:8]}%")
                    )
                )
                .order_by(Quotation.created_at.desc())
                .limit(25)
            ).scalars().all()

            # If PO number itself is an existing quote number
            for q in vendor_quotes:
                if clean_po and q.quotation_number and clean_po == q.quotation_number.strip().lower():
                    return q

            # Check if any line item model in PO matches an existing quotation from the same vendor
            if items_data:
                for it in items_data:
                    m_str = ""
                    if isinstance(it, dict):
                        m_str = (it.get("model") or it.get("instrument_type") or "").strip().lower()
                    elif hasattr(it, "description") and it.description:
                        m_str = str(it.description).lower()

                    if len(m_str) >= 4:
                        for q in vendor_quotes:
                            for q_it in q.line_items:
                                q_m = (q_it.model or q_it.instrument_type or "").strip().lower()
                                if q_m and len(q_m) >= 4 and (q_m in m_str or m_str in q_m):
                                    return q

        return None

    @staticmethod
    def find_competing_vendor_quotes(
        db: Session,
        make: Optional[str] = None,
        model: Optional[str] = None,
        instrument_type: Optional[str] = None,
        exclude_quote_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Find competing quotations from DIFFERENT vendors for the same product model or specification.
        """
        clean_model = (model or "").strip().lower()
        clean_make = (make or "").strip().lower()
        clean_type = (instrument_type or "").strip().lower()

        if not clean_model and not (clean_make and clean_type):
            return []

        from app.models.quotation import QuotationLineItem
        stmt = (
            select(QuotationLineItem)
            .join(QuotationLineItem.quotation)
            .join(Quotation.vendor, isouter=True)
            .where(Quotation.is_archived.is_(False))
        )

        if exclude_quote_id:
            stmt = stmt.where(QuotationLineItem.quotation_id != exclude_quote_id)

        items = db.execute(stmt).scalars().all()
        competing: List[Dict[str, Any]] = []

        seen_vendors = set()
        for it in items:
            it_m = (it.model or "").strip().lower()
            it_mk = (it.make or "").strip().lower()
            it_t = (it.instrument_type or "").strip().lower()
            q = it.quotation
            attrs = it.custom_attributes or {}
            if isinstance(attrs, str):
                try:
                    attrs = json.loads(attrs)
                except Exception:
                    attrs = {}
            if not isinstance(attrs, dict):
                attrs = {}
            v_name = q.vendor.name if (q and q.vendor) else attrs.get("vendor_name", "Vendor")

            # Check match: either model matches (>= 3 chars) or (make and instrument_type match)
            is_match = False
            if clean_model and len(clean_model) >= 3 and it_m and (clean_model == it_m or clean_model in it_m or it_m in clean_model):
                is_match = True
            elif clean_make and clean_type and it_mk == clean_make and it_t == clean_type:
                is_match = True

            if is_match and v_name not in seen_vendors:
                seen_vendors.add(v_name)
                competing.append({
                    "id": it.id,
                    "quotation_id": q.id if q else None,
                    "quote_ref": it.quote_ref,
                    "quote_date": it.quote_date,
                    "vendor": v_name,
                    "make": it.make,
                    "model": it.model,
                    "instrument_type": it.instrument_type,
                    "unit_price": float(it.unit_price or 0.0),
                    "quantity": it.quantity or 1,
                    "total_price": float(it.total_price or 0.0),
                    "warranty": attrs.get("warranty", "Standard"),
                    "delivery_terms": attrs.get("delivery_terms", "Standard"),
                    "payment_terms": attrs.get("payment_terms", "Standard"),
                    "contact_email": attrs.get("contact_email", ""),
                })

        return competing
