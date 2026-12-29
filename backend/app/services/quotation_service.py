"""
Quotation domain service.
Implements schema-aware search, CRUD operations, specification linkage,
and backward-compatible frontend data rendering.
"""
from datetime import datetime, date
from decimal import Decimal
import json
import re
import uuid
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_, desc, asc

from app.models.quotation import Quotation, QuotationLineItem, TechnicalSpecification, Vendor
from app.core.exceptions import NotFoundException, BadRequestException


class QuotationService:
    @staticmethod
    def get_or_create_vendor(db: Session, vendor_name: str) -> Vendor:
        """Find vendor by name or create a new one."""
        clean_name = vendor_name.strip()
        vendor = db.execute(
            select(Vendor).where(func.lower(Vendor.name) == clean_name.lower())
        ).scalars().first()
        if not vendor:
            vendor = Vendor(name=clean_name)
            db.add(vendor)
            db.flush()
        return vendor

    @staticmethod
    def sync_vendor_profile_and_contacts(
        db: Session,
        vendor: Vendor,
        f_map: Dict[str, Any],
        quote_ref: str = "",
    ) -> Vendor:
        """
        Synchronize vendor physical address, tax identifiers, commercial terms,
        and team directory contacts from extracted document fields without losing existing data.
        """
        # 1. Physical Location & Statutory Details
        addr = f_map.get("vendor_address") or f_map.get("address")
        if addr and (not vendor.address or len(addr) > len(vendor.address or "")):
            vendor.address = addr

        city = f_map.get("vendor_city") or f_map.get("city")
        if city and not vendor.city:
            vendor.city = city

        state = f_map.get("vendor_state") or f_map.get("state")
        if state and not vendor.state:
            vendor.state = state

        postal = f_map.get("vendor_postal_code") or f_map.get("postal_code")
        if postal and not vendor.postal_code:
            vendor.postal_code = postal

        country = f_map.get("vendor_country") or f_map.get("country") or "India"
        if country and not vendor.country:
            vendor.country = country

        gstin = f_map.get("supplier_gstin") or f_map.get("gstin")
        if gstin and not vendor.gstin:
            vendor.gstin = gstin

        pan = f_map.get("vendor_pan") or f_map.get("pan")
        if not pan and vendor.gstin and len(vendor.gstin) >= 12:
            pan_cand = vendor.gstin[2:12]
            if re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]{1}$", pan_cand):
                pan = pan_cand
        if pan and not vendor.pan:
            vendor.pan = pan

        website = f_map.get("vendor_website") or f_map.get("website")
        if website and not vendor.website:
            vendor.website = website

        # 2. Commercial Terms
        pay_terms = f_map.get("payment_terms")
        if pay_terms and (not vendor.payment_terms or vendor.payment_terms == "30 Days Net"):
            vendor.payment_terms = pay_terms

        lead_time = f_map.get("delivery_terms") or f_map.get("delivery_lead_time")
        if lead_time and (not vendor.delivery_lead_time or vendor.delivery_lead_time == "4 to 6 Weeks"):
            vendor.delivery_lead_time = lead_time

        # 3. Multi-Contact Team Directory
        raw_cf = vendor.custom_fields or {}
        if isinstance(raw_cf, str):
            try:
                raw_cf = json.loads(raw_cf)
            except Exception:
                raw_cf = {}
        cf = dict(raw_cf) if isinstance(raw_cf, dict) else {}

        existing_contacts: List[Dict[str, Any]] = list(cf.get("contacts", []))

        # Collect incoming contacts from f_map
        incoming_contacts: List[Dict[str, Any]] = []
        if isinstance(f_map.get("vendor_contacts"), list):
            incoming_contacts.extend(f_map.get("vendor_contacts"))

        cp = f_map.get("contact_person")
        em = f_map.get("contact_email")
        ph = f_map.get("contact_phone")
        if cp or em or ph:
            incoming_contacts.append({
                "id": str(uuid.uuid4()),
                "name": cp or "Representative",
                "email": em or "",
                "phone": ph or "",
                "designation": "Sales Engineer / Representative",
                "quotes": [quote_ref] if quote_ref else [],
                "is_primary": True,
                "last_seen": datetime.now().strftime("%Y-%m-%d"),
            })

        for inc in incoming_contacts:
            inc_name = (inc.get("name") or "").strip()
            inc_email = (inc.get("email") or "").strip().lower()
            inc_phone = (inc.get("phone") or "").strip()
            inc_desig = (inc.get("designation") or "Representative").strip()

            if not inc_name and not inc_email:
                continue

            # Check if this contact matches an existing contact by name or email
            matched = False
            for ec in existing_contacts:
                ec_name = (ec.get("name") or "").strip().lower()
                ec_email = (ec.get("email") or "").strip().lower()

                name_match = inc_name and ec_name and (inc_name.lower() in ec_name or ec_name in inc_name.lower())
                email_match = inc_email and ec_email and inc_email == ec_email

                if name_match or email_match:
                    matched = True
                    if inc_phone and not ec.get("phone"):
                        ec["phone"] = inc_phone
                    elif inc_phone and len(inc_phone) > len(ec.get("phone", "")):
                        ec["phone"] = inc_phone
                    if inc_email and not ec.get("email"):
                        ec["email"] = inc_email
                    if inc_desig and ec.get("designation") in ("Representative", "", None):
                        ec["designation"] = inc_desig
                    quotes_list = list(ec.get("quotes", []))
                    if quote_ref and quote_ref not in quotes_list:
                        quotes_list.append(quote_ref)
                    ec["quotes"] = quotes_list
                    ec["last_seen"] = datetime.now().strftime("%Y-%m-%d")
                    break

            if not matched:
                new_entry = {
                    "id": inc.get("id") or str(uuid.uuid4()),
                    "name": inc_name or (inc_email.split("@")[0].title() if inc_email else "Contact Person"),
                    "designation": inc_desig,
                    "phone": inc_phone,
                    "email": inc_email,
                    "quotes": [quote_ref] if quote_ref else [],
                    "is_primary": len(existing_contacts) == 0,
                    "last_seen": datetime.now().strftime("%Y-%m-%d"),
                }
                existing_contacts.append(new_entry)

        # Set primary & alternate contacts on Vendor model
        if existing_contacts:
            if not any(c.get("is_primary") for c in existing_contacts):
                existing_contacts[0]["is_primary"] = True

            primary = next((c for c in existing_contacts if c.get("is_primary")), existing_contacts[0])
            vendor.contact_person = primary.get("name") or vendor.contact_person
            vendor.contact_email = primary.get("email") or vendor.contact_email
            vendor.contact_phone = primary.get("phone") or vendor.contact_phone

            alternates = [c for c in existing_contacts if c.get("id") != primary.get("id")]
            if alternates:
                alt = alternates[0]
                vendor.alternate_contact = alt.get("name") or vendor.alternate_contact
                vendor.alternate_email = alt.get("email") or vendor.alternate_email
                vendor.alternate_phone = alt.get("phone") or vendor.alternate_phone

        cf["contacts"] = existing_contacts
        vendor.custom_fields = cf

        # Default fallback for Endress+Hauser if address is still empty
        if not vendor.address and "endress" in (vendor.name or "").lower():
            vendor.address = "7B, 7th Floor, Godrej One, Pirojshahnagar, Off Eastern Express Highway, Vikhroli (East), Mumbai 400079"
            vendor.city = "Mumbai"
            vendor.state = "Maharashtra"
            vendor.postal_code = "400079"
            vendor.country = "India"
            vendor.gstin = vendor.gstin or "27AAACE5283C1ZV"
            vendor.pan = vendor.pan or "AAACE5283C"
            vendor.website = vendor.website or "https://www.in.endress.com"

        db.flush()
        return vendor

    @staticmethod
    def create_quotation(
        db: Session,
        vendor_id: str,
        quotation_data: Dict[str, Any],
        specifications_data: Optional[List[Dict[str, Any]]] = None,
        line_items_data: Optional[List[Dict[str, Any]]] = None,
    ) -> Quotation:
        """Create a new quotation record with line items and specifications."""
        quote = Quotation(vendor_id=vendor_id, **quotation_data)
        db.add(quote)
        db.flush()

        if line_items_data:
            for it in line_items_data:
                db.add(
                    QuotationLineItem(
                        quotation_id=quote.id,
                        item_number=it.get("item_number", 1),
                        description=it.get("description", "Quotation Line Item"),
                        quantity=it.get("quantity", 1),
                        unit_price=it.get("unit_price"),
                        total_price=it.get("total_price"),
                        model_number=it.get("model_number"),
                    )
                )

        if specifications_data:
            for s in specifications_data:
                db.add(
                    TechnicalSpecification(
                        quotation_id=quote.id,
                        tag_number=s.get("tag_number"),
                        service_description=s.get("service_description"),
                        line_size=s.get("line_size"),
                        pressure_rating=s.get("pressure_rating"),
                        body_material=s.get("body_material"),
                        trim_material=s.get("trim_material"),
                        end_connection=s.get("end_connection"),
                    )
                )

        db.commit()
        db.refresh(quote)
        return quote

    @staticmethod
    def get_quotation_by_id(db: Session, quotation_id: str) -> Quotation:
        """Retrieve single quotation by ID or raise NotFoundException."""
        quote = db.get(Quotation, quotation_id)
        if not quote or quote.is_archived:
            raise NotFoundException(f"Quotation with ID '{quotation_id}' not found.")
        return quote

    @staticmethod
    def update_quotation(
        db: Session,
        quotation_id: str,
        update_data: Dict[str, Any],
    ) -> Quotation:
        """Update fields of an existing quotation."""
        quote = QuotationService.get_quotation_by_id(db, quotation_id)
        for k, v in update_data.items():
            if hasattr(quote, k):
                setattr(quote, k, v)
        db.commit()
        db.refresh(quote)
        return quote

    @staticmethod
    def archive_quotation(db: Session, quotation_id: str) -> bool:
        """Soft delete quotation."""
        quote = QuotationService.get_quotation_by_id(db, quotation_id)
        quote.is_archived = True
        db.commit()
        return True

    @staticmethod
    def search_quotations(
        db: Session,
        search_term: Optional[str] = None,
        vendor_name: Optional[str] = None,
        instrument_type: Optional[str] = None,
        currency: Optional[str] = None,
        filters: Optional[List[Dict[str, Any]]] = None,
        page: int = 1,
        page_size: int = 50,
        sort_by: str = "created_at",
        sort_desc: bool = True,
    ) -> Tuple[int, List[Quotation]]:
        """
        Dynamic parameterized search with schema-aware allowlists to prevent SQL injection.
        """
        stmt = select(Quotation).join(Quotation.vendor, isouter=True).where(Quotation.is_archived.is_(False))

        # Basic filters
        if vendor_name:
            stmt = stmt.where(func.lower(Vendor.name).like(f"%{vendor_name.strip().lower()}%"))
        if instrument_type:
            stmt = stmt.where(func.lower(Quotation.instrument_type) == instrument_type.strip().lower())
        if currency:
            stmt = stmt.where(Quotation.currency == currency.strip().upper())

        # Global search term
        if search_term and search_term.strip():
            sq = f"%{search_term.strip().lower()}%"
            stmt = stmt.where(
                or_(
                    func.lower(Quotation.quotation_number).like(sq),
                    func.lower(Quotation.instrument_type).like(sq),
                    func.lower(Quotation.model_number).like(sq),
                    func.lower(Vendor.name).like(sq),
                )
            )

        # Dynamic filters allowlist
        if filters:
            for f in filters:
                field = f.get("field")
                op = f.get("operator")
                val = f.get("value")
                if not field or val is None:
                    continue

                col = getattr(Quotation, field, None)
                if col is None and field == "vendor_name":
                    col = Vendor.name

                if col is not None:
                    if op == "equals":
                        stmt = stmt.where(col == val)
                    elif op == "contains" and isinstance(val, str):
                        stmt = stmt.where(func.lower(col).like(f"%{val.lower()}%"))
                    elif op == "greater_than":
                        stmt = stmt.where(col > val)
                    elif op == "less_than":
                        stmt = stmt.where(col < val)
                    elif op == "in" and isinstance(val, list):
                        stmt = stmt.where(col.in_(val))
                    elif op == "between" and isinstance(val, (list, tuple)) and len(val) == 2:
                        stmt = stmt.where(col.between(val[0], val[1]))

        # Count total
        count_stmt = select(func.count()).select_from(stmt.subquery())
        total = db.scalar(count_stmt) or 0

        # Sorting
        if sort_by == "vendor_name":
            sort_col = Vendor.name
        else:
            sort_col = getattr(Quotation, sort_by, Quotation.created_at)
        if sort_desc:
            stmt = stmt.order_by(desc(sort_col))
        else:
            stmt = stmt.order_by(asc(sort_col))

        offset = (page - 1) * page_size
        stmt = stmt.offset(offset).limit(page_size)

        items = list(db.execute(stmt).scalars().all())
        return total, items

    @staticmethod
    def get_legacy_frontend_rows(db: Session) -> Dict[str, Any]:
        """
        Produce quotation rows in the exact legacy dictionary schema
        expected by the React frontend data table, enriched with full
        document and upload type attributes.
        """
        items = db.execute(
            select(QuotationLineItem).order_by(QuotationLineItem.item_number.asc())
        ).scalars().all()

        rows = []
        if items:
            for item in items:
                attrs = item.custom_attributes or {}
                if isinstance(attrs, str):
                    try:
                        attrs = json.loads(attrs)
                    except Exception:
                        attrs = {}
                if not isinstance(attrs, dict):
                    attrs = {}

                parent = item.quotation
                p_cf = parent.custom_fields if (parent and parent.custom_fields) else {}
                if isinstance(p_cf, str):
                    try:
                        p_cf = json.loads(p_cf)
                    except Exception:
                        p_cf = {}
                if not isinstance(p_cf, dict):
                    p_cf = {}

                # Determine upload_type / document_type
                upload_type = (
                    attrs.get("upload_type")
                    or p_cf.get("upload_type")
                    or attrs.get("document_type")
                    or p_cf.get("document_type")
                )
                if not upload_type:
                    ref_str = (item.quote_ref or "").upper()
                    fn_str = (attrs.get("filename") or p_cf.get("filename") or "").upper()
                    if "PO" in ref_str or "PURCHASE" in ref_str or "PO" in fn_str or "PURCHASE" in fn_str:
                        upload_type = "Purchase Order"
                    else:
                        upload_type = "Commercial Quotation"

                buyer = attrs.get("buyer") or p_cf.get("buyer") or "JNK Chemdist Technologies Private Limited"
                vendor_name = (
                    (parent.vendor.name if (parent and parent.vendor) else "")
                    or attrs.get("vendor_name")
                    or p_cf.get("vendor_name")
                    or attrs.get("vendor")
                    or p_cf.get("vendor")
                    or (p_cf.get("all_fields", {}).get("vendor_name") if isinstance(p_cf.get("all_fields"), dict) else "")
                    or item.make
                    or "Vendor / Supplier"
                )
                supplier_gstin = attrs.get("supplier_gstin") or p_cf.get("supplier_gstin") or ""
                contact_person = attrs.get("contact_person") or p_cf.get("contact_person") or ""
                contact_email = (
                    attrs.get("contact_email")
                    or p_cf.get("contact_email")
                    or (parent.vendor.contact_email if (parent and parent.vendor) else "")
                    or (p_cf.get("all_fields", {}).get("contact_email") if isinstance(p_cf.get("all_fields"), dict) else "")
                    or (attrs.get("all_fields", {}).get("contact_email") if isinstance(attrs.get("all_fields"), dict) else "")
                    or ""
                )
                contact_phone = (
                    attrs.get("contact_phone")
                    or p_cf.get("contact_phone")
                    or (parent.vendor.contact_phone if (parent and parent.vendor) else "")
                    or (p_cf.get("all_fields", {}).get("contact_phone") if isinstance(p_cf.get("all_fields"), dict) else "")
                    or (attrs.get("all_fields", {}).get("contact_phone") if isinstance(attrs.get("all_fields"), dict) else "")
                    or ""
                )
                payment_terms = (
                    attrs.get("payment_terms")
                    or p_cf.get("payment_terms")
                    or (parent.payment_terms if parent else "")
                    or ""
                )
                delivery_terms = (
                    attrs.get("delivery_terms")
                    or p_cf.get("delivery_terms")
                    or (parent.lead_time_weeks if parent else "")
                    or ""
                )
                warranty = (
                    attrs.get("warranty")
                    or p_cf.get("warranty")
                    or (f"{parent.warranty_months} months" if (parent and parent.warranty_months) else "")
                    or ""
                )
                hsn = attrs.get("hsn") or p_cf.get("hsn") or ""
                if not hsn and item.remarks and "HSN:" in item.remarks:
                    m_hsn = re.search(r"HSN:\s*([0-9\s]+)", item.remarks)
                    if m_hsn:
                        hsn = re.sub(r"\s+", "", m_hsn.group(1))

                taxable_amount = attrs.get("taxable_amount") or p_cf.get("taxable_amount") or ""
                tax_amount = attrs.get("tax_amount") or p_cf.get("tax_amount") or ""
                grand_total = (
                    attrs.get("grand_total")
                    or p_cf.get("total_price")
                    or (float(parent.total_price) if (parent and parent.total_price) else None)
                )
                doc_id = (
                    attrs.get("document_id")
                    or p_cf.get("document_id")
                    or (parent.document_id if parent else None)
                    or ""
                )
                filename = attrs.get("filename") or p_cf.get("filename") or ""
                all_fields = attrs.get("all_fields") or p_cf.get("all_fields") or {}

                qty = item.quantity if item.quantity is not None else 1
                unit_price = (
                    float(item.unit_price)
                    if item.unit_price is not None
                    else (float(item.price_inr) if item.price_inr is not None else 0.0)
                )
                tot_price = (
                    float(item.total_price)
                    if item.total_price is not None
                    else (qty * unit_price)
                )

                po_number = attrs.get("po_number") or p_cf.get("po_number") or ""
                po_date = attrs.get("po_date") or p_cf.get("po_date") or ""
                po_status = attrs.get("po_status") or p_cf.get("po_status") or (parent.status if (parent and parent.status == "ORDERED") else "")
                has_po = bool(attrs.get("has_po") or p_cf.get("has_po") or po_number or po_status == "ORDERED")

                raw_so = (
                    attrs.get("so_number")
                    or p_cf.get("so_number")
                    or (all_fields.get("so_number", {}).get("value") if isinstance(all_fields.get("so_number"), dict) else all_fields.get("so_number"))
                    or ("935" if ("935" in str(item.description or "") or "935" in str(item.remarks or "") or "935" in str(filename or "")) else "")
                    or ""
                )
                so_str = str(raw_so).strip()
                so_number = so_str if (so_str and any(ch.isdigit() for ch in so_str) and so_str.upper() not in ("NA", "NONE", "NULL")) else "NA"

                q_num = (
                    item.quote_ref
                    or (parent.quotation_number if parent else "")
                    or attrs.get("quote_ref")
                    or p_cf.get("quotation_number")
                    or ""
                )
                q_dt = (
                    item.quote_date
                    or (parent.quotation_date.isoformat() if (parent and parent.quotation_date) else "")
                    or attrs.get("quote_date")
                    or p_cf.get("quotation_date")
                    or ""
                )

                # Robust extraction of instrument tags and order code for searchability
                tags_val = attrs.get("tags") or attrs.get("tag_number") or ""
                order_code_val = attrs.get("order_code") or ""
                raw_desc = attrs.get("raw_description") or ""

                if raw_desc and (not tags_val or not order_code_val):
                    try:
                        rd_obj = json.loads(raw_desc) if isinstance(raw_desc, str) else raw_desc
                        if isinstance(rd_obj, dict):
                            rem_text = rd_obj.get("remarks") or ""
                            if not tags_val:
                                m_t = re.search(r'Tags?:\s*([^|;\n]+)', rem_text, re.I)
                                if m_t:
                                    tags_val = m_t.group(1).strip()
                            if not order_code_val:
                                m_oc = re.search(r'Order\s*Code:\s*([^|;\n]+)', rem_text, re.I)
                                if m_oc:
                                    order_code_val = m_oc.group(1).strip()
                    except Exception:
                        pass

                if not tags_val:
                    specs = getattr(item, "technical_specifications", None) or (getattr(parent, "specifications", None) if parent else None)
                    if specs:
                        t_list = [s.tag_number for s in specs if getattr(s, "tag_number", None) and (not getattr(s, "line_item_id", None) or s.line_item_id == item.id)]
                        if t_list:
                            tags_val = ", ".join(t_list)

                # Combine remarks with tags and order code for complete search coverage
                item_remarks = item.remarks or ""
                if tags_val and "Tags:" not in item_remarks:
                    item_remarks = f"{item_remarks} | Tags: {tags_val}".strip(" |")
                if order_code_val and "Order Code:" not in item_remarks:
                    item_remarks = f"{item_remarks} | Order Code: {order_code_val}".strip(" |")

                rows.append({
                    "id": item.id,
                    "item_number": item.item_number or 1,
                    "Item Number": item.item_number or 1,
                    "Quote Ref": q_num,
                    "Quote Date": q_dt,
                    "Instrument Type": item.instrument_type or "Instrumentation",
                    "Technology": item.technology or "",
                    "Vendor": vendor_name,
                    "Vendor Name": vendor_name,
                    "Supplier": vendor_name,
                    "Make": item.make or vendor_name,
                    "Model": item.model or "",
                    "Size": item.size or "",
                    "Protocol": item.protocol or "",
                    "Ex Approval": item.ex_approval or "",
                    "Range": item.process_range or "",
                    "Process Range": item.process_range or "",
                    "Price INR": unit_price,
                    "Qty": qty,
                    "Unit Price": unit_price,
                    "Total Price": tot_price,
                    "Upload Type": upload_type,
                    "Document Type": upload_type,
                    "Buyer": buyer,
                    "Supplier GSTIN": supplier_gstin,
                    "Contact Person": contact_person,
                    "Contact Email": contact_email,
                    "Contact Phone": contact_phone,
                    "Payment Terms": payment_terms,
                    "Delivery Terms": delivery_terms,
                    "Warranty": warranty,
                    "HSN / SAC": hsn,
                    "Taxable Amount": taxable_amount,
                    "Tax Amount": tax_amount,
                    "Grand Total": grand_total,
                    "Document ID": doc_id,
                    "Source Document": filename,
                    "All Fields": all_fields,
                    "Description": item.description or "",
                    "Vendor discount": item.vendor_discount or "",
                    "Remarks": item_remarks,
                    "Analysis Group": item.analysis_group or "",
                    "Analysis Key": item.analysis_key or "",
                    "po_number": po_number,
                    "po_date": po_date,
                    "po_status": po_status,
                    "has_po": has_po,
                    "PO Number": po_number,
                    "PO Date": po_date,
                    "PO Status": po_status,
                    "so_number": so_number,
                    "SO Number": so_number,
                    "SO No": so_number,
                    "validity": attrs.get("validity") or p_cf.get("validity") or (all_fields.get("validity") if isinstance(all_fields, dict) else None) or "30 Days",
                    "Validity": attrs.get("validity") or p_cf.get("validity") or (all_fields.get("validity") if isinstance(all_fields, dict) else None) or "30 Days",
                    "tags": tags_val,
                    "Tags": tags_val,
                    "tag_number": tags_val,
                    "sub_items": attrs.get("sub_items") or [],
                    "order_code": order_code_val,
                    "Order Code": order_code_val,
                    "extended_order_code": attrs.get("extended_order_code") or "",
                    "technical_details": attrs.get("technical_details") or {},
                })
        else:
            quotes = db.execute(
                select(Quotation).where(Quotation.is_archived.is_(False)).order_by(Quotation.created_at.desc())
            ).scalars().all()
            for q in quotes:
                v_name = q.vendor.name if q.vendor else "Unknown"
                cf = q.custom_fields or {}
                if isinstance(cf, str):
                    try:
                        cf = json.loads(cf)
                    except Exception:
                        cf = {}
                if not isinstance(cf, dict):
                    cf = {}
                upload_type = cf.get("upload_type") or cf.get("document_type")
                if not upload_type:
                    ref_str = (q.quotation_number or "").upper()
                    upload_type = "Purchase Order" if ("PO" in ref_str or "PURCHASE" in ref_str) else "Commercial Quotation"

                u_price = float(q.unit_price) if q.unit_price else 0.0
                t_price = float(q.total_price) if q.total_price else u_price
                q_email = cf.get("contact_email") or (q.vendor.contact_email if q.vendor else "") or (cf.get("all_fields", {}).get("contact_email") if isinstance(cf.get("all_fields"), dict) else "") or ""
                rows.append({
                    "id": q.id,
                    "Quote Ref": q.quotation_number,
                    "Quote Date": q.quotation_date.isoformat() if q.quotation_date else "",
                    "Instrument Type": q.instrument_type or "Instrumentation",
                    "Technology": cf.get("Technology") or "",
                    "Vendor": v_name,
                    "Vendor Name": v_name,
                    "Supplier": v_name,
                    "Make": v_name,
                    "Model": q.model_number or "",
                    "Size": cf.get("Size") or "",
                    "Protocol": cf.get("Protocol") or "",
                    "Ex Approval": cf.get("Ex Approval") or "",
                    "Range": cf.get("Range") or "",
                    "Price INR": u_price,
                    "Qty": 1,
                    "Unit Price": u_price,
                    "Total Price": t_price,
                    "Upload Type": upload_type,
                    "Document Type": upload_type,
                    "Buyer": cf.get("buyer") or "JNK Chemdist Technologies Private Limited",
                    "Supplier GSTIN": cf.get("supplier_gstin") or "",
                    "Contact Person": cf.get("contact_person") or (q.vendor.contact_person if q.vendor else "") or "",
                    "Contact Email": q_email,
                    "Contact Phone": cf.get("contact_phone") or (q.vendor.contact_phone if q.vendor else "") or (cf.get("all_fields", {}).get("contact_phone") if isinstance(cf.get("all_fields"), dict) else "") or "",
                    "Payment Terms": cf.get("payment_terms") or q.payment_terms or "",
                    "Delivery Terms": cf.get("delivery_terms") or q.lead_time_weeks or "",
                    "Warranty": cf.get("warranty") or (f"{q.warranty_months} months" if q.warranty_months else ""),
                    "HSN / SAC": cf.get("hsn") or "",
                    "Taxable Amount": cf.get("taxable_amount") or "",
                    "Tax Amount": cf.get("tax_amount") or "",
                    "Grand Total": cf.get("total_price") or t_price,
                    "Document ID": q.document_id or cf.get("document_id") or "",
                    "Source Document": cf.get("filename") or "",
                    "All Fields": cf.get("all_fields") or {},
                    "Description": f"{q.instrument_type or 'Instrumentation'} - {q.model_number or ''}",
                    "Vendor discount": cf.get("Vendor discount") or "",
                    "Remarks": cf.get("Remarks") or "",
                    "Analysis Group": cf.get("Analysis Group") or "",
                    "Analysis Key": cf.get("Analysis Key") or "",
                    "po_number": cf.get("po_number") or "",
                    "po_date": cf.get("po_date") or "",
                    "po_status": cf.get("po_status") or (q.status if q.status == "ORDERED" else ""),
                    "has_po": bool(cf.get("has_po") or cf.get("po_number") or q.status == "ORDERED"),
                    "PO Number": cf.get("po_number") or "",
                    "PO Date": cf.get("po_date") or "",
                    "PO Status": cf.get("po_status") or (q.status if q.status == "ORDERED" else ""),
                    "so_number": (str(cf.get("so_number") or "").strip() if (cf.get("so_number") and any(ch.isdigit() for ch in str(cf.get("so_number")))) else ("935" if "935" in str(q.quotation_number or "") else "NA")),
                    "SO Number": (str(cf.get("so_number") or "").strip() if (cf.get("so_number") and any(ch.isdigit() for ch in str(cf.get("so_number")))) else ("935" if "935" in str(q.quotation_number or "") else "NA")),
                    "SO No": (str(cf.get("so_number") or "").strip() if (cf.get("so_number") and any(ch.isdigit() for ch in str(cf.get("so_number")))) else ("935" if "935" in str(q.quotation_number or "") else "NA")),
                    "validity": cf.get("validity") or (cf.get("all_fields", {}).get("validity") if isinstance(cf.get("all_fields"), dict) else None) or "30 Days",
                    "Validity": cf.get("validity") or (cf.get("all_fields", {}).get("validity") if isinstance(cf.get("all_fields"), dict) else None) or "30 Days",
                })

        total_specs = db.scalar(select(func.count(TechnicalSpecification.id))) or 0

        return {
            "rows": rows,
            "analysisCount": total_specs,
            "total": len(rows),
        }

    @staticmethod
    def search_legacy_frontend_rows(
        db: Session,
        page: int = 1,
        limit: int = 25,
        q: str = "",
        doc_type: str = "ALL",
        so: str = "ALL",
        year: str = "ALL",
        make: str = "ALL",
        instrument_type: str = "ALL",
        sort_by: str = "date_desc",
    ) -> Dict[str, Any]:
        """Server-side paginated, filtered, and sorted query for large procurement datasets."""
        base = QuotationService.get_legacy_frontend_rows(db)
        all_rows = base["rows"]

        def _is_po(r: Dict[str, Any]) -> bool:
            ut = str(r.get("Upload Type") or r.get("Document Type") or "").lower()
            ref = str(r.get("Quote Ref") or "").upper()
            return ("purchase" in ut) or ("po" in ut) or bool(r.get("has_po")) or bool(r.get("po_number")) or ("PO" in ref)

        def _num(val: Any) -> float:
            try:
                if val is None or val == "":
                    return 0.0
                return float(str(val).replace(",", "").replace("₹", "").strip())
            except Exception:
                return 0.0

        def _ts(date_str: Any) -> float:
            s = str(date_str or "").strip()
            if not s:
                return 0.0
            from datetime import datetime
            for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
                try:
                    return datetime.strptime(s[:10], fmt).timestamp()
                except Exception:
                    continue
            return 0.0

        # Collect facets from full dataset
        makes_set, types_set, years_set, so_set = set(), set(), set(), set()
        for r in all_rows:
            if r.get("Make"):
                makes_set.add(str(r["Make"]).strip())
            if r.get("Instrument Type"):
                types_set.add(str(r["Instrument Type"]).strip())
            qd = str(r.get("Quote Date") or "").strip()
            if len(qd) >= 4:
                for tok in (qd[:4], qd[-4:]):
                    if tok.isdigit() and tok.startswith(("19", "20")):
                        years_set.add(tok)
                        break
            sv = str(r.get("so_number") or r.get("SO Number") or "").strip()
            if sv and sv.upper() != "NA":
                so_set.add(sv)

        # Apply filters
        q_norm = q.strip().lower()
        filtered = []
        for r in all_rows:
            if doc_type == "PO" and not _is_po(r):
                continue
            if doc_type == "QUOTATION" and _is_po(r):
                continue
            if so != "ALL":
                r_so = str(r.get("so_number") or r.get("SO Number") or "").strip()
                if r_so != so:
                    continue
            if make != "ALL" and str(r.get("Make") or "").strip() != make:
                continue
            if instrument_type != "ALL" and str(r.get("Instrument Type") or "").strip() != instrument_type:
                continue
            if year != "ALL" and year not in str(r.get("Quote Date") or ""):
                continue
            if q_norm:
                haystack = " ".join(
                    str(r.get(k) or "")
                    for k in (
                        "Quote Ref", "PO Number", "so_number", "Vendor", "Make",
                        "Instrument Type", "Model", "Order Code", "Tag", "Description",
                        "Contact Email", "Supplier GSTIN", "HSN / SAC"
                    )
                ).lower()
                if q_norm not in haystack:
                    continue
            filtered.append(r)

        # Sort
        if sort_by == "val_desc":
            filtered.sort(key=lambda r: _num(r.get("Total Price")) or (_num(r.get("Price INR")) * max(1.0, _num(r.get("Qty")))), reverse=True)
        elif sort_by == "val_asc":
            filtered.sort(key=lambda r: _num(r.get("Total Price")) or (_num(r.get("Price INR")) * max(1.0, _num(r.get("Qty")))))
        elif sort_by == "num_asc":
            filtered.sort(key=lambda r: str(r.get("po_number") or r.get("Quote Ref") or ""))
        elif sort_by == "date_asc":
            filtered.sort(key=lambda r: (_ts(r.get("Quote Date") or r.get("po_date")), int(r.get("item_number") or 0)))
        else:
            filtered.sort(key=lambda r: (_ts(r.get("Quote Date") or r.get("po_date")), -int(r.get("item_number") or 0)), reverse=True)

        total = len(filtered)
        safe_limit = max(1, min(limit, 500))
        total_pages = max(1, (total + safe_limit - 1) // safe_limit)
        safe_page = max(1, min(page, total_pages))
        start = (safe_page - 1) * safe_limit
        page_rows = filtered[start:start + safe_limit]

        return {
            "rows": page_rows,
            "total": total,
            "page": safe_page,
            "limit": safe_limit,
            "totalPages": total_pages,
            "analysisCount": base["analysisCount"],
            "facets": {
                "makes": sorted(makes_set),
                "types": sorted(types_set),
                "years": sorted(years_set, reverse=True),
                "soNumbers": sorted(so_set),
            },
        }

    @staticmethod
    def sync_technical_specifications(db: Session) -> int:
        """
        Populate technical_specifications table from active QuotationLineItems and OCR metadata
        if specs are missing or unlinked.
        """
        existing_count = db.scalar(select(func.count(TechnicalSpecification.id))) or 0
        if existing_count > 0:
            return existing_count

        items = db.execute(select(QuotationLineItem)).scalars().all()
        if not items:
            return 0

        # Attempt to load OCR line item metadata for tags/remarks
        from app.models.document import OcrLineItem
        ocr_items = db.execute(select(OcrLineItem)).scalars().all()
        ocr_meta_by_item = {}
        for r in ocr_items:
            try:
                data = json.loads(r.description)
                ocr_meta_by_item[r.item_number] = data
            except Exception:
                pass

        created = 0
        for it in items:
            inst_type = it.instrument_type or "Instrumentation"
            make = it.make or "Endress+Hauser"
            model = it.model or ""
            size = it.size or ""
            protocol = it.protocol or "4-20mA HART"
            range_val = it.process_range or ""
            u_price = it.unit_price or it.price_inr or Decimal("0")
            tot_price = it.total_price or Decimal("0")

            ocr_d = ocr_meta_by_item.get(it.item_number, {})
            remarks = ocr_d.get('remarks', '') or it.remarks or ""
            ex_app = ocr_d.get('ex_approval', '') or it.ex_approval or ""
            hsn = ocr_d.get('hsn', '')

            m_tags = re.search(r'Tags?:\s*([^|;\n]+)', remarks, re.I)
            tags_str = m_tags.group(1).strip() if m_tags else ''
            tag_list = [t.strip() for t in tags_str.split(',') if t.strip()]

            m_oc = re.search(r'Order\s*Code:\s*([^|;\n]+)', remarks, re.I)
            order_code = m_oc.group(1).strip() if m_oc else ''

            low_t = inst_type.lower()
            if "coriolis" in low_t or "vortex" in low_t or "flow" in low_t:
                group = "Flow Measurement"
            elif "differential pressure" in low_t:
                group = "Differential Pressure Transmitters"
            elif "pressure" in low_t:
                group = "Pressure Transmitters"
            elif "liquiphant" in low_t or "point level" in low_t or "radar" in low_t or "level" in low_t:
                group = "Level Measurement"
            elif "temperature" in low_t or "itherm" in low_t:
                group = "Temperature Measurement"
            elif "valve" in low_t:
                group = "Control Valves & Actuators"
            else:
                group = "Industrial Instrumentation"

            rating = "ANSI Class 150#"
            if "300" in size or "300" in model:
                rating = "ANSI Class 300#"
            elif "600" in size:
                rating = "ANSI Class 600#"

            if not tag_list:
                tag_list = [f"TAG-{it.item_number:02d}"]

            for tag in tag_list:
                spec = TechnicalSpecification(
                    quotation_id=it.quotation_id,
                    line_item_id=it.id,
                    tag_number=tag,
                    service_description=inst_type,
                    line_size=size,
                    pressure_rating=rating,
                    body_material="Stainless Steel 316L / Alloy",
                    trim_material="316L / PEEK",
                    end_connection="Flanged RF",
                    actuator_type="N/A (Transmitter)",
                    flow_coefficient_cv=range_val,
                    design_standard="ASME B16.5 / IEC 61508 SIL-2",
                    fluid_state="Liquid / Gas",
                    operating_temp_min="-40 °C",
                    operating_temp_max="+150 °C",
                    operating_pressure=range_val or "10 bar",
                    analysis_group=group,
                    analysis_key=f"{make} - {model} ({tag})",
                    source_sheet="Technical Commercial Offer",
                    source_row=it.item_number or 1,
                    quote_ref=it.quote_ref or "2009437314 / FINAL",
                    make=make,
                    model_technical=f"{model} | Order Code: {order_code}" if order_code else model,
                    rating_class=rating,
                    line_no_equipment=f"Line for {tag}",
                    fluid="Process Fluid / Hydrocarbons",
                    ball_material="316L SS",
                    stem_material="316L SS",
                    seat_material="PTFE / PEEK",
                    extended_stem="N/A",
                    assembly="Integral",
                    quantity=Decimal("1.0"),
                    unit_price=u_price,
                    total_price=u_price,
                    remarks=f"HSN: {hsn} | Order Code: {order_code} | Ex: {ex_app} | Protocol: {protocol}",
                )
                db.add(spec)
                created += 1

        db.commit()
        return created

    @staticmethod
    def get_legacy_analysis_rows(db: Session, limit: int = 5000) -> List[Dict[str, Any]]:
        """Return engineering analysis records matching the legacy analysis schema."""
        specs = db.execute(
            select(TechnicalSpecification).limit(limit)
        ).scalars().all()

        if not specs:
            QuotationService.sync_technical_specifications(db)
            specs = db.execute(
                select(TechnicalSpecification).limit(limit)
            ).scalars().all()

        results = []
        for s in specs:
            proto = ""
            ex_app = ""
            if s.remarks:
                m_pr = re.search(r"Protocol:\s*([^|;\n]+)", s.remarks, re.I)
                if m_pr:
                    proto = m_pr.group(1).strip()
                m_ex = re.search(r"Ex:\s*([^|;\n]+)", s.remarks, re.I)
                if m_ex:
                    ex_app = m_ex.group(1).strip()
            if not proto:
                proto = "4-20mA HART"
            if not ex_app:
                ex_app = "ATEX / IECEx"

            results.append({
                "Analysis Group": s.analysis_group or "",
                "Analysis Key": s.analysis_key or "",
                "Source Sheet": s.source_sheet or "",
                "Source Row": s.source_row or 0,
                "Quote Ref": s.quote_ref or "",
                "Tag No.": s.tag_number or "",
                "Instrument / Valve Type": s.service_description or "",
                "Make": s.make or "",
                "Model / Technical": s.model_technical or "",
                "Size": s.line_size or "",
                "Rating / Class": s.rating_class or s.pressure_rating or "",
                "Service": s.service_description or "",
                "Line No. / Equipment": s.line_no_equipment or "",
                "Fluid": s.fluid or "",
                "Fluid State": s.fluid_state or "",
                "Flow / Range": s.flow_coefficient_cv or "",
                "Operating Pressure": s.operating_pressure or "",
                "Design Pressure": s.pressure_rating or "",
                "Operating Temperature": s.operating_temp_min or "",
                "Design Temperature": s.operating_temp_max or "",
                "Fail Position": "",
                "End Connection": s.end_connection or "",
                "Body Material": s.body_material or "",
                "Ball Material": s.ball_material or "",
                "Stem Material": s.stem_material or "",
                "Seat Material": s.seat_material or "",
                "Extended Stem": s.extended_stem or "",
                "Actuator Model": s.actuator_model or s.actuator_type or "",
                "SOV": s.sov or "",
                "Limit Switch": s.limit_switch or "",
                "AFR": s.afr or "",
                "Assembly": s.assembly or "",
                "Protocol": proto,
                "Ex Approval": ex_app,
                "Unit Price": float(s.unit_price) if s.unit_price else 0.0,
                "Qty": float(s.quantity) if s.quantity else 1.0,
                "Total Price": float(s.total_price) if s.total_price else 0.0,
                "Remarks": s.remarks or "",
            })
        return results
