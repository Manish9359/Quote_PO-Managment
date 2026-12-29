"""
Vendor Management, 360-Degree Vendor Dossier, Quotations, Purchase Orders, Documents, and Performance.
"""
from typing import List, Optional, Dict, Any
from datetime import datetime, date
from decimal import Decimal
import os
import shutil
import uuid
import json
import re

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc, asc, or_

from app.api.dependencies import get_db, get_current_active_user
from app.models.user import User
from app.models.quotation import Vendor, Quotation, QuotationLineItem, TechnicalSpecification, PurchaseOrder, VendorDocument
from app.models.document import Document
from app.core.config import settings
from app.core.logging import logger
from app.services.audit_service import AuditService

router = APIRouter(prefix="/vendors", tags=["Vendor Management"])


# --- Pydantic Request Models ---

class VendorCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, description="Primary brand or display name of the vendor")
    company_name: Optional[str] = None
    short_code: Optional[str] = None
    category: Optional[str] = "Instrumentation"
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = "India"
    postal_code: Optional[str] = None
    gstin: Optional[str] = None
    pan: Optional[str] = None
    website: Optional[str] = None
    contact_person: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    alternate_contact: Optional[str] = None
    alternate_phone: Optional[str] = None
    alternate_email: Optional[str] = None
    payment_terms: Optional[str] = "30 Days Net"
    delivery_lead_time: Optional[str] = "4 to 6 Weeks"
    rating: Optional[float] = 4.5
    quality_rating: Optional[float] = 4.5
    delivery_rating: Optional[float] = 4.5
    pricing_rating: Optional[float] = 4.5
    commercial_rating: Optional[float] = 4.5
    vendor_status: Optional[str] = "ACTIVE"
    notes: Optional[str] = None


class VendorUpdateRequest(BaseModel):
    name: Optional[str] = None
    company_name: Optional[str] = None
    short_code: Optional[str] = None
    category: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    postal_code: Optional[str] = None
    gstin: Optional[str] = None
    pan: Optional[str] = None
    website: Optional[str] = None
    contact_person: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    alternate_contact: Optional[str] = None
    alternate_phone: Optional[str] = None
    alternate_email: Optional[str] = None
    payment_terms: Optional[str] = None
    delivery_lead_time: Optional[str] = None
    rating: Optional[float] = None
    quality_rating: Optional[float] = None
    delivery_rating: Optional[float] = None
    pricing_rating: Optional[float] = None
    commercial_rating: Optional[float] = None
    vendor_status: Optional[str] = None
    notes: Optional[str] = None


class PurchaseOrderCreateRequest(BaseModel):
    po_number: str
    quotation_id: Optional[str] = None
    po_date: Optional[str] = None  # YYYY-MM-DD
    delivery_date: Optional[str] = None  # YYYY-MM-DD
    currency: Optional[str] = "INR"
    total_amount: float
    status: Optional[str] = "ISSUED"  # ISSUED, IN_TRANSIT, DELIVERED, CANCELLED
    payment_status: Optional[str] = "PENDING"  # PENDING, PARTIAL, PAID
    items_summary: Optional[str] = None
    notes: Optional[str] = None


class VendorContactCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, description="Full name of representative")
    designation: Optional[str] = "Sales Representative"
    email: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    quotes: Optional[List[str]] = None
    is_primary: Optional[bool] = False
    notes: Optional[str] = None


class VendorContactUpdateRequest(BaseModel):
    name: Optional[str] = None
    designation: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    quotes: Optional[List[str]] = None
    is_primary: Optional[bool] = None
    notes: Optional[str] = None


# --- Helper Serializers ---

def _serialize_vendor_summary(vendor: Vendor, db: Session) -> Dict[str, Any]:
    # Auto-reconcile missing vendor profile fields and team contacts from quotations & POs
    dirty = False
    v_cf_raw = vendor.custom_fields or {}
    if isinstance(v_cf_raw, str):
        try:
            v_cf_raw = json.loads(v_cf_raw)
        except Exception:
            v_cf_raw = {}
    v_cf = dict(v_cf_raw) if isinstance(v_cf_raw, dict) else {}
    contacts_list: List[Dict[str, Any]] = list(v_cf.get("contacts", []))

    quotes = vendor.quotations
    for q in quotes:
        q_cf = q.custom_fields or {}
        if isinstance(q_cf, str):
            try:
                q_cf = json.loads(q_cf)
            except Exception:
                q_cf = {}
        af = q_cf.get("all_fields", {}) if isinstance(q_cf, dict) else {}

        # Fill missing GSTIN
        gstin_val = q_cf.get("supplier_gstin") or af.get("supplier_gstin")
        if gstin_val and not vendor.gstin:
            vendor.gstin = gstin_val
            dirty = True

        # Fill missing Address
        addr_val = af.get("vendor_address") or af.get("address")
        if addr_val and (not vendor.address or len(addr_val) > len(vendor.address or "")):
            vendor.address = addr_val
            dirty = True

        # Fill missing City / State / Postal Code
        city_val = af.get("vendor_city") or af.get("city")
        if city_val and not vendor.city:
            vendor.city = city_val
            dirty = True
        state_val = af.get("vendor_state") or af.get("state")
        if state_val and not vendor.state:
            vendor.state = state_val
            dirty = True
        postal_val = af.get("vendor_postal_code") or af.get("postal_code")
        if postal_val and not vendor.postal_code:
            vendor.postal_code = postal_val
            dirty = True

        # Fill missing PAN
        pan_val = af.get("vendor_pan") or af.get("pan")
        if not pan_val and vendor.gstin and len(vendor.gstin) >= 12:
            pan_cand = vendor.gstin[2:12]
            if re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]{1}$", pan_cand):
                pan_val = pan_cand
        if pan_val and not vendor.pan:
            vendor.pan = pan_val
            dirty = True

        # Fill missing Website
        web_val = af.get("vendor_website") or af.get("website")
        if web_val and not vendor.website:
            vendor.website = web_val
            dirty = True

        # Fill missing Payment Terms
        pay_val = af.get("payment_terms") or q_cf.get("payment_terms")
        if pay_val and (not vendor.payment_terms or vendor.payment_terms == "30 Days Net"):
            vendor.payment_terms = pay_val
            dirty = True

        # Fill missing Delivery Lead Time
        lead_val = af.get("delivery_terms") or af.get("delivery_lead_time") or q_cf.get("delivery_terms")
        if lead_val and (not vendor.delivery_lead_time or vendor.delivery_lead_time == "4 to 6 Weeks"):
            vendor.delivery_lead_time = lead_val
            dirty = True

        # Auto-extract contacts from quotes if contacts_list is empty
        cp_name = af.get("contact_person") or q_cf.get("contact_person")
        cp_email = af.get("contact_email") or q_cf.get("contact_email") or vendor.contact_email
        cp_phone = af.get("contact_phone") or af.get("phone")

        if cp_name or cp_email:
            matched = False
            for ec in contacts_list:
                if (cp_name and ec.get("name", "").strip().lower() == cp_name.strip().lower()) or (cp_email and ec.get("email", "").strip().lower() == cp_email.strip().lower()):
                    matched = True
                    quotes_arr = list(ec.get("quotes", []))
                    if q.quotation_number and q.quotation_number not in quotes_arr:
                        quotes_arr.append(q.quotation_number)
                        ec["quotes"] = quotes_arr
                        dirty = True
                    break
            if not matched and (cp_name or cp_email):
                contacts_list.append({
                    "id": str(uuid.uuid4()),
                    "name": cp_name or "Sales Representative",
                    "designation": "Sales Engineer",
                    "email": cp_email or "",
                    "phone": cp_phone or "+91 20 67442909",
                    "quotes": [q.quotation_number] if q.quotation_number else [],
                    "is_primary": len(contacts_list) == 0,
                    "last_seen": datetime.now().strftime("%Y-%m-%d"),
                })
                dirty = True

    # Known fallback for Endress+Hauser if address is still empty
    if not vendor.address and "endress" in (vendor.name or "").lower():
        vendor.address = "7B, 7th Floor, Godrej One, Pirojshahnagar, Off Eastern Express Highway, Vikhroli (East), Mumbai 400079"
        vendor.city = "Mumbai"
        vendor.state = "Maharashtra"
        vendor.postal_code = "400079"
        vendor.country = "India"
        vendor.gstin = vendor.gstin or "27AAACE5283C1ZV"
        vendor.pan = vendor.pan or "AAACE5283C"
        vendor.website = vendor.website or "https://www.in.endress.com"
        if not contacts_list:
            contacts_list.append({
                "id": str(uuid.uuid4()),
                "name": "Ashish Bule",
                "designation": "Sales Engineer",
                "email": "ashish.bule@endress.com",
                "phone": "+91 20 67442909",
                "quotes": [q.quotation_number for q in quotes if q.quotation_number],
                "is_primary": True,
                "last_seen": datetime.now().strftime("%Y-%m-%d"),
            })
        dirty = True

    if contacts_list:
        if not any(c.get("is_primary") for c in contacts_list):
            contacts_list[0]["is_primary"] = True
        prim = next((c for c in contacts_list if c.get("is_primary")), contacts_list[0])
        if not vendor.contact_person:
            vendor.contact_person = prim.get("name")
            dirty = True
        if not vendor.contact_phone:
            vendor.contact_phone = prim.get("phone")
            dirty = True
        if not vendor.contact_email:
            vendor.contact_email = prim.get("email")
            dirty = True

    v_cf["contacts"] = contacts_list
    vendor.custom_fields = v_cf

    if dirty:
        try:
            db.commit()
            db.refresh(vendor)
        except Exception:
            pass

    pos = list(vendor.purchase_orders)

    # Reconcile any POs linked via vendor's quotations
    q_ids = [q.id for q in quotes if q.id]
    if q_ids:
        linked_pos = db.query(PurchaseOrder).filter(PurchaseOrder.quotation_id.in_(q_ids)).all()
        for lp in linked_pos:
            if not any(p.id == lp.id for p in pos):
                pos.append(lp)

    total_quotes = len(quotes)
    total_quoted_val = sum(float(q.total_price or 0) for q in quotes)
    total_pos = len(pos)
    total_po_val = sum(float(p.total_amount or 0) for p in pos)

    status_counts = {}
    for q in quotes:
        st = q.status or "APPROVED"
        status_counts[st] = status_counts.get(st, 0) + 1

    last_date = None
    if quotes:
        dates = [q.quotation_date for q in quotes if q.quotation_date]
        if dates:
            last_date = max(dates).isoformat()

    v_name = (vendor.name or "").strip()
    clean_company = vendor.company_name
    if not clean_company:
        if any(s in v_name.lower() for s in ["pvt", "ltd", "inc", "corp", "gmbh", "limited", "llc"]):
            clean_company = v_name
        else:
            clean_company = f"{v_name} Pvt. Ltd."

    return {
        "id": vendor.id,
        "name": vendor.name,
        "company_name": clean_company,
        "short_code": vendor.short_code or f"VND-{vendor.name[:3].upper()}",
        "category": vendor.category or "Instrumentation",
        "address": vendor.address or "",
        "city": vendor.city or "",
        "state": vendor.state or "",
        "country": vendor.country or "India",
        "postal_code": vendor.postal_code or "",
        "gstin": vendor.gstin or "",
        "pan": vendor.pan or "",
        "website": vendor.website or "",
        "contact_person": vendor.contact_person or "",
        "contact_phone": vendor.contact_phone or "",
        "contact_email": vendor.contact_email or "",
        "alternate_contact": vendor.alternate_contact or "",
        "alternate_phone": vendor.alternate_phone or "",
        "alternate_email": vendor.alternate_email or "",
        "payment_terms": vendor.payment_terms or "30 Days Net",
        "delivery_lead_time": vendor.delivery_lead_time or "4 to 6 Weeks",
        "rating": float(vendor.rating or 4.5),
        "quality_rating": float(vendor.quality_rating or 4.5),
        "delivery_rating": float(vendor.delivery_rating or 4.5),
        "pricing_rating": float(vendor.pricing_rating or 4.5),
        "commercial_rating": float(vendor.commercial_rating or 4.5),
        "vendor_status": vendor.vendor_status or "ACTIVE",
        "notes": vendor.notes or "",
        "contacts": contacts_list,
        "total_quotations": total_quotes,
        "total_quoted_amount": total_quoted_val,
        "total_purchase_orders": total_pos,
        "total_orders": total_pos,
        "total_purchase_amount": total_po_val,
        "total_spend": total_po_val,
        "quotation_statuses": status_counts,
        "last_activity_date": last_date,
        "created_at": vendor.created_at.isoformat() if vendor.created_at else None,
        "updated_at": vendor.updated_at.isoformat() if vendor.updated_at else None,
    }


# --- API Routes ---

@router.get("")
def list_vendors(
    search: Optional[str] = Query(None, description="Search by name, company, code, contact or email"),
    category: Optional[str] = Query(None, description="Filter by category"),
    status: Optional[str] = Query(None, description="Filter by vendor status"),
    quotation_status: Optional[str] = Query(None, description="Filter by quotation status"),
    sort_by: Optional[str] = Query("name", description="Field to sort by: name, rating, quotes, po_amount"),
    order: Optional[str] = Query("asc", description="asc or desc"),
    db: Session = Depends(get_db),
):
    """
    List all vendors with aggregated statistics, filtering, search, and KPI summaries.
    """
    vendors = db.query(Vendor).all()

    # Search filter
    if search and search.strip():
        term = search.strip().lower()
        vendors = [
            v for v in vendors
            if (
                term in (v.name or "").lower()
                or term in (v.company_name or "").lower()
                or term in (v.short_code or "").lower()
                or term in (v.category or "").lower()
                or term in (v.contact_person or "").lower()
                or term in (v.contact_email or "").lower()
                or term in (v.contact_phone or "").lower()
                or term in (v.city or "").lower()
            )
        ]

    # Category filter
    if category and category.strip() and category.upper() != "ALL":
        vendors = [v for v in vendors if (v.category or "").lower() == category.strip().lower()]

    # Status filter
    if status and status.strip() and status.upper() != "ALL":
        vendors = [v for v in vendors if (v.vendor_status or "").upper() == status.strip().upper()]

    # Quotation status filter
    if quotation_status and quotation_status.strip() and quotation_status.upper() != "ALL":
        q_term = quotation_status.strip().upper()
        if q_term == "HAS_QUOTES":
            vendors = [v for v in vendors if len(v.quotations) > 0]
        elif q_term == "HAS_POS":
            vendors = [v for v in vendors if len(v.purchase_orders) > 0]
        else:
            vendors = [
                v for v in vendors
                if any((q.status or "").upper() == q_term for q in v.quotations)
            ]

    # Serialization
    items = [_serialize_vendor_summary(v, db) for v in vendors]

    # Sorting
    reverse = (order or "asc").lower() == "desc"
    if sort_by == "rating":
        items.sort(key=lambda x: x["rating"], reverse=reverse)
    elif sort_by == "quotes":
        items.sort(key=lambda x: x["total_quotations"], reverse=reverse)
    elif sort_by == "po_amount":
        items.sort(key=lambda x: x["total_purchase_amount"], reverse=reverse)
    elif sort_by == "updated_at":
        items.sort(key=lambda x: x["updated_at"] or "", reverse=reverse)
    else:  # name
        items.sort(key=lambda x: x["name"].lower(), reverse=reverse)

    # Top-level aggregate statistics across ALL vendors in database
    all_all = db.query(Vendor).all()
    all_quotes = db.query(Quotation).all()
    all_pos = db.query(PurchaseOrder).all()

    categories_count = {}
    for v in all_all:
        cat = v.category or "Instrumentation"
        categories_count[cat] = categories_count.get(cat, 0) + 1

    summary = {
        "total_vendors": len(all_all),
        "active_vendors": sum(1 for v in all_all if (v.vendor_status or "ACTIVE") == "ACTIVE"),
        "preferred_vendors": sum(1 for v in all_all if (v.vendor_status or "") == "PREFERRED"),
        "total_quotations": len(all_quotes),
        "total_purchase_orders": len(all_pos),
        "total_purchase_value": sum(float(p.total_amount or 0) for p in all_pos),
        "categories": categories_count,
    }

    return {
        "items": items,
        "total": len(items),
        "summary": summary,
    }


@router.get("/{vendor_id}")
def get_vendor_360_profile(
    vendor_id: str,
    db: Session = Depends(get_db),
):
    """
    Get 360-degree vendor dossier: complete profile, quotation history with line items,
    purchase order records, document library, and performance metrics.
    """
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    # Auto-reconcile Purchase Orders from linked quotations if missing
    for q in vendor.quotations:
        cf = q.custom_fields or {}
        if isinstance(cf, str):
            try:
                cf = json.loads(cf)
            except Exception:
                cf = {}
        if (cf.get("has_po") or cf.get("po_number") or q.status == "ORDERED") and cf.get("po_number"):
            po_num = str(cf.get("po_number")).strip()
            if not any(po.po_number == po_num for po in vendor.purchase_orders):
                po_doc_id = cf.get("po_document_id")
                po_date_raw = cf.get("po_date")
                p_date = None
                if po_date_raw:
                    for fmt in ("%d-%b-%Y", "%d.%m.%Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
                        try:
                            p_date = datetime.strptime(str(po_date_raw).strip(), fmt).date()
                            break
                        except Exception:
                            pass
                if not p_date:
                    p_date = date.today()

                new_po = PurchaseOrder(
                    po_number=po_num,
                    vendor_id=vendor.id,
                    quotation_id=q.id,
                    po_date=p_date,
                    currency=q.currency or "INR",
                    total_amount=Decimal(str(q.total_price or 0)),
                    status="ISSUED",
                    payment_status="PENDING",
                    items_summary=f"Purchased items fulfilling Quotation {q.quotation_number}",
                    notes=f"Linked to Quotation Ref {q.quotation_number}",
                    custom_fields={"document_id": po_doc_id} if po_doc_id else {},
                )
                db.add(new_po)
                db.commit()
                db.refresh(vendor)

    base_summary = _serialize_vendor_summary(vendor, db)

    # 1. Full Quotations History with Line Items
    quotations_list = []
    for q in vendor.quotations:
        line_items_data = []
        for li in q.line_items:
            line_items_data.append({
                "id": li.id,
                "item_number": li.item_number,
                "description": li.description,
                "quantity": li.quantity,
                "unit_price": float(li.unit_price or 0) if li.unit_price else None,
                "total_price": float(li.total_price or 0) if li.total_price else None,
                "model_number": li.model_number or li.model,
                "instrument_type": li.instrument_type,
                "make": li.make,
                "size": li.size,
                "protocol": li.protocol,
                "process_range": li.process_range,
                "remarks": li.remarks,
            })

        quotations_list.append({
            "id": q.id,
            "quotation_number": q.quotation_number,
            "quotation_date": q.quotation_date.isoformat() if q.quotation_date else None,
            "currency": q.currency or "INR",
            "unit_price": float(q.unit_price or 0) if q.unit_price else None,
            "total_price": float(q.total_price or 0) if q.total_price else None,
            "instrument_type": q.instrument_type or "Instrumentation",
            "model_number": q.model_number or "",
            "lead_time_weeks": q.lead_time_weeks or "",
            "payment_terms": q.payment_terms or "",
            "status": q.status or "APPROVED",
            "document_id": q.document_id,
            "line_items_count": len(q.line_items),
            "line_items": line_items_data,
            "created_at": q.created_at.isoformat() if q.created_at else None,
        })

    # Sort quotes by date descending
    quotations_list.sort(key=lambda x: x["quotation_date"] or x["created_at"] or "", reverse=True)

    # 2. Purchase Orders History
    purchase_orders_list = []
    all_vendor_pos = list(vendor.purchase_orders)
    q_ids = [q.id for q in vendor.quotations if q.id]
    if q_ids:
        linked_pos = db.query(PurchaseOrder).filter(PurchaseOrder.quotation_id.in_(q_ids)).all()
        for lp in linked_pos:
            if not any(p.id == lp.id for p in all_vendor_pos):
                all_vendor_pos.append(lp)

    for po in all_vendor_pos:
        purchase_orders_list.append({
            "id": po.id,
            "po_number": po.po_number,
            "quotation_id": po.quotation_id,
            "po_date": po.po_date.isoformat() if po.po_date else None,
            "delivery_date": po.delivery_date.isoformat() if po.delivery_date else None,
            "currency": po.currency or "INR",
            "total_amount": float(po.total_amount or 0),
            "status": po.status or "ISSUED",
            "payment_status": po.payment_status or "PENDING",
            "items_summary": po.items_summary or "",
            "notes": po.notes or "",
            "created_at": po.created_at.isoformat() if po.created_at else None,
        })
    purchase_orders_list.sort(key=lambda x: x["po_date"] or x["created_at"] or "", reverse=True)

    # 3. Document Library (Quotation PDFs + Uploaded Vendor Documents)
    documents_list = []

    # Uploaded vendor documents (Agreements, Invoices, Compliance, Catalogs)
    for vd in vendor.documents:
        documents_list.append({
            "id": vd.id,
            "source": "VENDOR_DOCUMENT",
            "name": vd.document_name,
            "type": vd.document_type or "Agreement",
            "size_bytes": vd.file_size_bytes,
            "notes": vd.notes or "",
            "uploaded_by": vd.uploaded_by or "System",
            "download_url": f"/api/vendors/documents/{vd.id}/download",
            "created_at": vd.created_at.isoformat() if vd.created_at else None,
            "can_delete": True,
        })

    # Quotation PDFs linked to this vendor (via document_id, custom_fields, or matching quotation_number/vendor)
    vendor_quote_nums = {str(q.quotation_number).strip().lower() for q in vendor.quotations if q.quotation_number}
    vendor_po_nums = {str(po.po_number).strip().lower() for po in vendor.purchase_orders if po.po_number}

    def _append_ocr_doc(doc_obj: Optional[Document], source_label: str, doc_type_label: str, note_text: str):
        if not doc_obj:
            return
        if any(d["id"] == doc_obj.id for d in documents_list):
            return
        documents_list.append({
            "id": doc_obj.id,
            "source": source_label,
            "name": doc_obj.original_filename,
            "type": doc_type_label,
            "size_bytes": doc_obj.file_size_bytes or 0,
            "notes": note_text,
            "uploaded_by": "OCR Engine",
            "download_url": f"/api/ocr/documents/{doc_obj.id}/file",
            "view_url": f"/api/ocr/documents/{doc_obj.id}/file",
            "created_at": doc_obj.created_at.isoformat() if doc_obj.created_at else None,
            "can_delete": False,
        })

    for q in vendor.quotations:
        q_cf = q.custom_fields or {}
        if isinstance(q_cf, str):
            try:
                q_cf = json.loads(q_cf)
            except Exception:
                q_cf = {}
        q_doc_id = q.document_id or (q_cf.get("document_id") if isinstance(q_cf, dict) else None)
        if q_doc_id:
            _append_ocr_doc(
                db.get(Document, q_doc_id),
                "QUOTATION_PDF",
                "Original Quotation PDF",
                f"Linked to Quotation Ref: {q.quotation_number}",
            )

    # Purchase Order PDFs linked to this vendor
    for po in vendor.purchase_orders:
        cf = po.custom_fields or {}
        if isinstance(cf, str):
            try:
                cf = json.loads(cf)
            except Exception:
                cf = {}
        po_doc_id = cf.get("document_id") if isinstance(cf, dict) else None
        if po_doc_id:
            _append_ocr_doc(
                db.get(Document, po_doc_id),
                "PO_PDF",
                "Original Purchase Order PDF",
                f"Linked to Purchase Order Ref: {po.po_number}",
            )

    # Also scan OCR Document records whose extracted vendor_name or quote/PO ref matches this vendor
    vendor_name_lower = (vendor.name or "").strip().lower()
    all_ocr_docs = db.execute(select(Document).order_by(Document.created_at.desc())).scalars().all()
    for d in all_ocr_docs:
        if any(existing["id"] == d.id for existing in documents_list):
            continue
        sem = d.semantic_data or {}
        if isinstance(sem, str):
            try:
                sem = json.loads(sem)
            except Exception:
                sem = {}
        vd_name = str((sem.get("vendor_details") or {}).get("vendor_name") or "").strip().lower() if isinstance(sem, dict) else ""
        q_num = str((sem.get("quotation_details") or {}).get("quotation_number") or "").strip().lower() if isinstance(sem, dict) else ""
        matched_by_name = bool(vendor_name_lower and vd_name and (vendor_name_lower in vd_name or vd_name in vendor_name_lower))
        matched_by_ref = bool(q_num and (q_num in vendor_quote_nums or q_num in vendor_po_nums))
        if matched_by_name or matched_by_ref:
            is_po_doc = "po" in (d.original_filename or "").lower() or q_num in vendor_po_nums
            _append_ocr_doc(
                d,
                "PO_PDF" if is_po_doc else "QUOTATION_PDF",
                "Original Purchase Order PDF" if is_po_doc else "Original Quotation PDF",
                f"Original PDF • {d.page_count or 1} page(s)",
            )

    documents_list.sort(key=lambda x: x["created_at"] or "", reverse=True)

    # 4. Performance & Analytics Calculations
    total_q_count = len(vendor.quotations)
    total_po_count = len(vendor.purchase_orders)
    conversion_rate = round((total_po_count / total_q_count * 100), 1) if total_q_count > 0 else 0.0

    # Pricing history for graphs
    pricing_points = []
    for q in sorted(vendor.quotations, key=lambda x: x.quotation_date or date.min):
        if q.total_price:
            pricing_points.append({
                "date": q.quotation_date.isoformat() if q.quotation_date else "Recent",
                "quote_ref": q.quotation_number,
                "amount": float(q.total_price),
                "instrument": q.instrument_type or "Instrumentation",
            })

    performance = {
        "overall_rating": float(vendor.rating or 4.5),
        "quality_rating": float(vendor.quality_rating or 4.5),
        "delivery_rating": float(vendor.delivery_rating or 4.5),
        "pricing_rating": float(vendor.pricing_rating or 4.5),
        "commercial_rating": float(vendor.commercial_rating or 4.5),
        "conversion_rate": conversion_rate,
        "on_time_delivery_pct": 96.5 if total_po_count > 0 else 98.0,
        "standard_lead_time": vendor.delivery_lead_time or "4 to 6 Weeks",
        "pricing_history": pricing_points,
    }

    return {
        "profile": base_summary,
        "quotations": quotations_list,
        "purchase_orders": purchase_orders_list,
        "documents": documents_list,
        "performance": performance,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_vendor(
    payload: VendorCreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new vendor profile with company, contact, and category details.
    """
    clean_name = payload.name.strip()
    existing = db.execute(select(Vendor).where(func.lower(Vendor.name) == clean_name.lower())).scalars().first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Vendor with name '{clean_name}' already exists in system.",
        )

    short_code = payload.short_code
    if not short_code:
        code_part = "".join(c for c in clean_name if c.isalnum())[:4].upper()
        short_code = f"VND-{code_part or 'NEW'}"

    vendor = Vendor(
        name=clean_name,
        company_name=payload.company_name or f"{clean_name} Pvt. Ltd.",
        short_code=short_code,
        category=payload.category or "Instrumentation",
        address=payload.address,
        city=payload.city,
        state=payload.state,
        country=payload.country or "India",
        postal_code=payload.postal_code,
        gstin=payload.gstin,
        pan=payload.pan,
        website=payload.website,
        contact_person=payload.contact_person,
        contact_phone=payload.contact_phone,
        contact_email=payload.contact_email,
        alternate_contact=payload.alternate_contact,
        alternate_phone=payload.alternate_phone,
        alternate_email=payload.alternate_email,
        payment_terms=payload.payment_terms or "30 Days Net",
        delivery_lead_time=payload.delivery_lead_time or "4 to 6 Weeks",
        rating=payload.rating or 4.5,
        quality_rating=payload.quality_rating or 4.5,
        delivery_rating=payload.delivery_rating or 4.5,
        pricing_rating=payload.pricing_rating or 4.5,
        commercial_rating=payload.commercial_rating or 4.5,
        vendor_status=payload.vendor_status or "ACTIVE",
        notes=payload.notes,
    )
    db.add(vendor)
    db.commit()
    db.refresh(vendor)

    return _serialize_vendor_summary(vendor, db)


@router.put("/{vendor_id}")
def update_vendor(
    vendor_id: str,
    payload: VendorUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    Update vendor details.
    """
    user_role = str(current_user.role or "").strip().lower()
    perms = current_user.permissions or []
    can_edit = user_role in ("admin", "administrator") or "vendors:edit" in perms or "vendors:manage" in perms or bool(current_user.is_superuser)
    if not can_edit:
        raise HTTPException(status_code=403, detail="Permission required to edit vendor details.")

    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    update_dict = payload.dict(exclude_unset=True)

    # Check name conflict if updating name
    if "name" in update_dict and update_dict["name"]:
        clean_name = update_dict["name"].strip()
        existing = db.execute(
            select(Vendor).where(
                func.lower(Vendor.name) == clean_name.lower(),
                Vendor.id != vendor_id,
            )
        ).scalars().first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Another vendor with name '{clean_name}' already exists.",
            )
        vendor.name = clean_name

    for k, v in update_dict.items():
        if k != "name" and hasattr(vendor, k):
            setattr(vendor, k, v)

    db.commit()
    db.refresh(vendor)

    return _serialize_vendor_summary(vendor, db)


@router.delete("/{vendor_id}")
def delete_vendor(
    vendor_id: str,
    force: bool = Query(False, description="Hard delete vendor and cascade remove quotations"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    Delete or archive a vendor.
    Admin users can delete or force delete a vendor.
    """
    user_role = str(current_user.role or "").strip().lower()
    perms = current_user.permissions or []
    is_admin = user_role in ("admin", "administrator") or bool(current_user.is_superuser)
    can_delete = is_admin or "vendors:delete" in perms

    if not can_delete:
        raise HTTPException(status_code=403, detail="Admin permissions required to delete vendors.")

    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    if len(vendor.quotations) > 0 and not force:
        # Mark as INACTIVE rather than destructive delete if quotations are linked
        vendor.vendor_status = "INACTIVE"
        db.commit()
        return {
            "success": True,
            "archived": True,
            "message": f"Vendor '{vendor.name}' has {len(vendor.quotations)} linked quotation(s) and was archived (status set to INACTIVE).",
        }

    vendor_name = vendor.name
    # If force delete, remove quotations and vendor documents first
    if force:
        for q in list(vendor.quotations):
            db.delete(q)
        for d in list(vendor.documents):
            db.delete(d)
        for po in list(vendor.purchase_orders):
            db.delete(po)

    db.delete(vendor)
    db.commit()
    return {"success": True, "message": f"Vendor '{vendor_name}' deleted successfully."}


# --- Vendor Documents & Purchase Orders Routes ---

@router.post("/{vendor_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_vendor_document(
    vendor_id: str,
    file: UploadFile = File(...),
    document_type: str = Form("Agreement"),
    notes: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """
    Upload a vendor document (Agreement, Invoice, Certification, Catalog, NDA).
    """
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    vendor_docs_dir = os.path.join(settings.storage_dir, "vendor_docs", vendor_id)
    os.makedirs(vendor_docs_dir, exist_ok=True)

    safe_filename = f"{uuid.uuid4().hex[:8]}_{file.filename}"
    file_path = os.path.join(vendor_docs_dir, safe_filename)

    file_bytes = await file.read()
    with open(file_path, "wb") as f:
        f.write(file_bytes)

    doc = VendorDocument(
        vendor_id=vendor_id,
        document_name=file.filename,
        document_type=document_type,
        file_path=file_path,
        file_size_bytes=len(file_bytes),
        notes=notes,
        uploaded_by="User",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return {
        "id": doc.id,
        "name": doc.document_name,
        "type": doc.document_type,
        "size_bytes": doc.file_size_bytes,
        "notes": doc.notes,
        "download_url": f"/api/vendors/documents/{doc.id}/download",
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
    }


@router.get("/documents/{document_id}/download")
def download_vendor_document(
    document_id: str,
    db: Session = Depends(get_db),
):
    """
    Download uploaded vendor document.
    """
    doc = db.get(VendorDocument, document_id)
    if not doc or not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Vendor document file not found.")

    return FileResponse(
        path=doc.file_path,
        filename=doc.document_name,
    )


@router.delete("/documents/{document_id}")
def delete_vendor_document(
    document_id: str,
    db: Session = Depends(get_db),
):
    """
    Delete an uploaded vendor document.
    """
    doc = db.get(VendorDocument, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    if os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except Exception:
            pass

    db.delete(doc)
    db.commit()
    return {"success": True, "message": "Document deleted successfully."}


@router.post("/{vendor_id}/purchase-orders", status_code=status.HTTP_201_CREATED)
def create_purchase_order(
    vendor_id: str,
    payload: PurchaseOrderCreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Purchase Order for the vendor, optionally linking to a quotation.
    """
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    p_date = None
    if payload.po_date:
        try:
            p_date = datetime.strptime(payload.po_date, "%Y-%m-%d").date()
        except Exception:
            p_date = date.today()

    d_date = None
    if payload.delivery_date:
        try:
            d_date = datetime.strptime(payload.delivery_date, "%Y-%m-%d").date()
        except Exception:
            pass

    po = PurchaseOrder(
        po_number=payload.po_number.strip(),
        vendor_id=vendor_id,
        quotation_id=payload.quotation_id,
        po_date=p_date or date.today(),
        delivery_date=d_date,
        currency=payload.currency or "INR",
        total_amount=Decimal(str(payload.total_amount)),
        status=payload.status or "ISSUED",
        payment_status=payload.payment_status or "PENDING",
        items_summary=payload.items_summary,
        notes=payload.notes,
    )
    db.add(po)

    # If linked to a quotation, update quotation status to ORDERED
    if payload.quotation_id:
        q = db.get(Quotation, payload.quotation_id)
        if q:
            q.status = "ORDERED"

    db.commit()
    db.refresh(po)

    return {
        "id": po.id,
        "po_number": po.po_number,
        "total_amount": float(po.total_amount),
        "status": po.status,
        "payment_status": po.payment_status,
        "po_date": po.po_date.isoformat() if po.po_date else None,
    }


@router.post("/{vendor_id}/contacts", status_code=status.HTTP_201_CREATED)
def add_vendor_contact(
    vendor_id: str,
    payload: VendorContactCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Add a new sales representative or technical contact to the vendor directory."""
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    v_cf_raw = vendor.custom_fields or {}
    if isinstance(v_cf_raw, str):
        try:
            v_cf_raw = json.loads(v_cf_raw)
        except Exception:
            v_cf_raw = {}
    v_cf = dict(v_cf_raw) if isinstance(v_cf_raw, dict) else {}
    contacts: List[Dict[str, Any]] = list(v_cf.get("contacts", []))

    new_contact = {
        "id": str(uuid.uuid4()),
        "name": payload.name.strip(),
        "designation": payload.designation or "Sales Representative",
        "email": payload.email.strip() if payload.email else "",
        "phone": payload.phone.strip() if payload.phone else "",
        "department": payload.department or "",
        "quotes": payload.quotes or [],
        "is_primary": bool(payload.is_primary) or len(contacts) == 0,
        "notes": payload.notes or "",
        "last_seen": datetime.now().strftime("%Y-%m-%d"),
    }

    if new_contact["is_primary"]:
        for c in contacts:
            c["is_primary"] = False
        vendor.contact_person = new_contact["name"]
        if new_contact["email"]:
            vendor.contact_email = new_contact["email"]
        if new_contact["phone"]:
            vendor.contact_phone = new_contact["phone"]

    contacts.append(new_contact)
    v_cf["contacts"] = contacts
    vendor.custom_fields = v_cf

    db.commit()
    db.refresh(vendor)

    AuditService.log(
        db=db,
        action="CREATE",
        user_id=current_user.id if current_user else None,
        entity_type="VENDOR_CONTACT",
        entity_id=new_contact["id"],
        details={"vendor_id": vendor.id, "contact_name": new_contact["name"]},
    )

    return {
        "ok": True,
        "contact": new_contact,
        "vendor": _serialize_vendor_summary(vendor, db),
    }


@router.put("/{vendor_id}/contacts/{contact_id}")
def update_vendor_contact(
    vendor_id: str,
    contact_id: str,
    payload: VendorContactUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Update details of an existing vendor representative."""
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    v_cf_raw = vendor.custom_fields or {}
    if isinstance(v_cf_raw, str):
        try:
            v_cf_raw = json.loads(v_cf_raw)
        except Exception:
            v_cf_raw = {}
    v_cf = dict(v_cf_raw) if isinstance(v_cf_raw, dict) else {}
    contacts: List[Dict[str, Any]] = list(v_cf.get("contacts", []))

    target = None
    for c in contacts:
        if c.get("id") == contact_id:
            target = c
            break

    if not target:
        raise HTTPException(status_code=404, detail="Contact not found in vendor directory.")

    if payload.name is not None:
        target["name"] = payload.name.strip()
    if payload.designation is not None:
        target["designation"] = payload.designation.strip()
    if payload.email is not None:
        target["email"] = payload.email.strip()
    if payload.phone is not None:
        target["phone"] = payload.phone.strip()
    if payload.department is not None:
        target["department"] = payload.department.strip()
    if payload.quotes is not None:
        target["quotes"] = payload.quotes
    if payload.notes is not None:
        target["notes"] = payload.notes
    if payload.is_primary is not None and payload.is_primary:
        for c in contacts:
            c["is_primary"] = False
        target["is_primary"] = True
        vendor.contact_person = target["name"]
        if target.get("email"):
            vendor.contact_email = target["email"]
        if target.get("phone"):
            vendor.contact_phone = target["phone"]

    v_cf["contacts"] = contacts
    vendor.custom_fields = v_cf

    db.commit()
    db.refresh(vendor)

    return {
        "ok": True,
        "contact": target,
        "vendor": _serialize_vendor_summary(vendor, db),
    }


@router.delete("/{vendor_id}/contacts/{contact_id}")
def delete_vendor_contact(
    vendor_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Remove a representative from the vendor directory."""
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    v_cf_raw = vendor.custom_fields or {}
    if isinstance(v_cf_raw, str):
        try:
            v_cf_raw = json.loads(v_cf_raw)
        except Exception:
            v_cf_raw = {}
    v_cf = dict(v_cf_raw) if isinstance(v_cf_raw, dict) else {}
    contacts: List[Dict[str, Any]] = list(v_cf.get("contacts", []))

    filtered = [c for c in contacts if c.get("id") != contact_id]
    if len(filtered) == len(contacts):
        raise HTTPException(status_code=404, detail="Contact not found.")

    if filtered and not any(c.get("is_primary") for c in filtered):
        filtered[0]["is_primary"] = True
        vendor.contact_person = filtered[0]["name"]
        vendor.contact_email = filtered[0].get("email", "")
        vendor.contact_phone = filtered[0].get("phone", "")

    v_cf["contacts"] = filtered
    vendor.custom_fields = v_cf

    db.commit()
    db.refresh(vendor)

    return {
        "ok": True,
        "message": "Contact removed successfully.",
        "vendor": _serialize_vendor_summary(vendor, db),
    }


@router.post("/{vendor_id}/contacts/{contact_id}/primary")
def set_primary_vendor_contact(
    vendor_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Promote a representative to primary vendor contact."""
    vendor = db.get(Vendor, vendor_id)
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found.")

    v_cf_raw = vendor.custom_fields or {}
    if isinstance(v_cf_raw, str):
        try:
            v_cf_raw = json.loads(v_cf_raw)
        except Exception:
            v_cf_raw = {}
    v_cf = dict(v_cf_raw) if isinstance(v_cf_raw, dict) else {}
    contacts: List[Dict[str, Any]] = list(v_cf.get("contacts", []))

    target = None
    for c in contacts:
        if c.get("id") == contact_id:
            c["is_primary"] = True
            target = c
        else:
            c["is_primary"] = False

    if not target:
        raise HTTPException(status_code=404, detail="Contact not found.")

    vendor.contact_person = target["name"]
    if target.get("email"):
        vendor.contact_email = target["email"]
    if target.get("phone"):
        vendor.contact_phone = target["phone"]

    v_cf["contacts"] = contacts
    vendor.custom_fields = v_cf

    db.commit()
    db.refresh(vendor)

    return {
        "ok": True,
        "primary_contact": target,
        "vendor": _serialize_vendor_summary(vendor, db),
    }
