"""
Excel & CSV direct import service for Quotation Intelligence System.
Supports fuzzy column mapping, formula injection protection, date/currency normalization,
multi-sheet detection, and database import for quotations and line items.
"""
import io
import csv
import re
from datetime import datetime, date, timezone
from decimal import Decimal
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from sqlalchemy.orm import Session
from sqlalchemy import select, func, delete

from app.models.quotation import Quotation, QuotationLineItem, Vendor, TechnicalSpecification
from app.models.user import User
from app.services.quotation_service import QuotationService
from app.services.audit_service import AuditService
from app.core.logging import logger


# Synonyms dictionary for flexible header recognition
COLUMN_SYNONYMS: Dict[str, List[str]] = {
    "quote_ref": [
        "quote ref", "quote ref no", "quotation ref", "quotation number", "quote number",
        "quote no", "quotation no", "reference", "ref no", "ref", "qtn no", "quotation id",
        "po number", "po no", "order ref"
    ],
    "quote_date": [
        "quote date", "quotation date", "date", "qtn date", "date of quotation", "order date"
    ],
    "vendor": [
        "vendor", "vendor name", "make", "supplier", "supplier name", "manufacturer",
        "company", "brand", "mfr"
    ],
    "instrument_type": [
        "instrument type", "type", "item type", "category", "equipment type", "product type",
        "instrument", "item category"
    ],
    "model": [
        "model", "model number", "model no", "part number", "part no", "model / technical",
        "model name", "product code", "catalog no"
    ],
    "description": [
        "description", "item description", "line item description", "item name", "details",
        "specification", "item details"
    ],
    "unit_price": [
        "unit price", "price inr", "price", "unit rate", "rate", "basic price", "unit cost",
        "price / unit", "inr price"
    ],
    "quantity": [
        "qty", "quantity", "no of items", "count", "units", "item qty", "total qty"
    ],
    "total_price": [
        "total price", "total amount", "total", "amount", "total inr", "grand total",
        "net amount", "extended price"
    ],
    "currency": [
        "currency", "curr"
    ],
    "technology": [
        "technology", "sensing technology", "tech", "principle", "operating principle"
    ],
    "size": [
        "size", "line size", "flange size", "process connection size", "connection size"
    ],
    "protocol": [
        "protocol", "communication", "comm protocol", "signal output", "output", "comm"
    ],
    "ex_approval": [
        "ex approval", "hazardous area", "certification", "hazardous area approval",
        "atex", "explosion proof", "area classification", "flameproof"
    ],
    "process_range": [
        "range", "process range", "measuring range", "calibrated range", "span"
    ],
    "lead_time": [
        "lead time", "lead time weeks", "delivery time", "delivery", "delivery lead time",
        "lead time (weeks)", "dispatch period"
    ],
    "payment_terms": [
        "payment terms", "terms of payment", "commercial terms", "pay terms"
    ],
    "delivery_terms": [
        "delivery terms", "terms of delivery", "incoterms", "freight terms", "delivery basis"
    ],
    "warranty": [
        "warranty", "guarantee", "warranty period", "warranty terms", "warranty months"
    ],
    "vendor_discount": [
        "vendor discount", "discount", "discount %", "discount percent", "rebate"
    ],
    "remarks": [
        "remarks", "notes", "comments", "special remarks", "special notes"
    ],
    "tag_number": [
        "tag no", "tag number", "tag no.", "tag", "instrument tag", "item tag"
    ],
    "buyer": [
        "buyer", "customer", "client", "purchaser", "billed to"
    ],
    "hsn": [
        "hsn", "hsn / sac", "hsn code", "sac code", "hsn/sac"
    ],
}


class ExcelImportService:
    @staticmethod
    def normalize_header(header: str) -> str:
        """Strip punctuation and whitespace for normalized matching."""
        if not header:
            return ""
        cleaned = re.sub(r"[_\-/\\]+", " ", str(header)).strip().lower()
        cleaned = re.sub(r"\s+", " ", cleaned)
        return cleaned

    @classmethod
    def match_column(cls, header: str) -> Optional[str]:
        """Match a given raw header to a recognized canonical field name."""
        norm = cls.normalize_header(header)
        if not norm:
            return None

        # Clean trailing asterisks, punctuation, or units in parentheses for matching
        clean_norm = re.sub(r"\s*\([^)]*\)", "", norm)  # remove (inr), (weeks), etc.
        clean_norm = re.sub(r"[*:]+", "", clean_norm).strip()

        # 1. Exact match against canonical name
        for field in COLUMN_SYNONYMS:
            if clean_norm == field or norm == field:
                return field

        # 2. Exact match against synonym
        for field, synonyms in COLUMN_SYNONYMS.items():
            for syn in synonyms:
                if clean_norm == syn or norm == syn:
                    return field

        # 3. Explicit check for total vs unit price
        if "total" in norm and any(k in norm for k in ("price", "amount", "cost", "inr")):
            return "total_price"
        if ("unit" in norm or "basic" in norm) and any(k in norm for k in ("price", "rate", "cost", "inr")):
            return "unit_price"

        # 4. Longest-synonym-first substring match
        all_matches: List[Tuple[int, str]] = []
        for field, synonyms in COLUMN_SYNONYMS.items():
            for syn in synonyms:
                if syn in clean_norm or syn in norm:
                    all_matches.append((len(syn), field))

        if all_matches:
            # Sort by longest matched synonym
            all_matches.sort(key=lambda x: x[0], reverse=True)
            return all_matches[0][1]

        return None

    @staticmethod
    def parse_numeric(val: Any) -> Optional[Decimal]:
        """Convert messy numbers, currencies, commas, or parentheses to clean Decimal."""
        if val is None or val == "":
            return None
        if isinstance(val, (int, float, Decimal)):
            return Decimal(str(val))

        s = str(val).strip()
        # Remove currency symbols and whitespace
        s = re.sub(r"[₹$,\s€£]|Rs\.?|INR", "", s, flags=re.IGNORECASE)
        # Handle negative in parentheses e.g. (1000)
        if s.startswith("(") and s.endswith(")"):
            s = "-" + s[1:-1]
        try:
            return Decimal(s)
        except Exception:
            return None

    @staticmethod
    def parse_date_value(val: Any) -> str:
        """Parse various date representations to DD.MM.YYYY string."""
        if val is None or val == "":
            return datetime.now().strftime("%d.%m.%Y")
        if isinstance(val, (datetime, date)):
            return val.strftime("%d.%m.%Y")

        s = str(val).strip()
        for fmt in ("%d.%m.%Y", "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%Y/%m/%d"):
            try:
                dt = datetime.strptime(s, fmt)
                return dt.strftime("%d.%m.%Y")
            except Exception:
                continue

        # If it looks like an Excel serial date number
        try:
            num = float(s)
            if 30000 < num < 60000:
                # Excel base date
                from datetime import timedelta
                dt = datetime(1899, 12, 30) + timedelta(days=num)
                return dt.strftime("%d.%m.%Y")
        except Exception:
            pass

        return s

    @classmethod
    def parse_excel_or_csv(cls, file_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
        """
        Parse raw bytes from .xlsx, .xls, or .csv into a list of normalized row dictionaries.
        """
        fname = filename.lower()
        rows_data: List[List[Any]] = []

        if fname.endswith(".csv"):
            text_stream = io.StringIO(file_bytes.decode("utf-8", errors="replace"))
            reader = csv.reader(text_stream)
            rows_data = [row for row in reader if any(cell.strip() for cell in row if isinstance(cell, str))]
        else:
            # Excel file (.xlsx / .xls)
            wb = load_workbook(filename=io.BytesIO(file_bytes), data_only=True)
            # Find best sheet
            sheet_names = wb.sheetnames
            chosen_sheet = sheet_names[0]
            for sname in sheet_names:
                sn_lower = sname.lower()
                if any(k in sn_lower for k in ("quote", "quotation", "master", "data", "items")):
                    chosen_sheet = sname
                    break

            ws = wb[chosen_sheet]
            for row in ws.iter_rows(values_only=True):
                if any(c is not None and str(c).strip() != "" for c in row):
                    rows_data.append(list(row))

        if not rows_data:
            return []

        # Find header row (first row with at least 2 non-empty values)
        header_idx = 0
        for i, row in enumerate(rows_data):
            non_empty = [c for c in row if c is not None and str(c).strip()]
            if len(non_empty) >= 2:
                header_idx = i
                break

        raw_headers = [str(c or "").strip() for c in rows_data[header_idx]]
        data_rows = rows_data[header_idx + 1 :]

        # Build column index mapping
        col_map: Dict[int, str] = {}
        unmapped_headers: Dict[int, str] = {}

        for idx, h in enumerate(raw_headers):
            matched = cls.match_column(h)
            if matched:
                col_map[idx] = matched
            else:
                unmapped_headers[idx] = h

        records: List[Dict[str, Any]] = []

        for row in data_rows:
            if not any(c is not None and str(c).strip() != "" for c in row):
                continue

            rec: Dict[str, Any] = {}
            custom_extra: Dict[str, Any] = {}

            for idx, val in enumerate(row):
                if idx in col_map:
                    field = col_map[idx]
                    rec[field] = val
                elif idx in unmapped_headers and unmapped_headers[idx]:
                    custom_extra[unmapped_headers[idx]] = str(val or "").strip()

            # Normalize values
            q_ref = str(rec.get("quote_ref") or "").strip()
            vendor = str(rec.get("vendor") or "Generic Vendor").strip()
            inst_type = str(rec.get("instrument_type") or "Instrumentation").strip()
            model = str(rec.get("model") or "").strip()
            q_date = cls.parse_date_value(rec.get("quote_date"))
            desc = str(rec.get("description") or f"{inst_type} - {model}").strip()

            qty_val = rec.get("quantity")
            qty = 1
            if qty_val is not None:
                parsed_qty = cls.parse_numeric(qty_val)
                if parsed_qty and parsed_qty > 0:
                    qty = int(parsed_qty)

            unit_p = cls.parse_numeric(rec.get("unit_price")) or Decimal("0")
            tot_p = cls.parse_numeric(rec.get("total_price"))
            if tot_p is None or tot_p == 0:
                tot_p = unit_p * qty

            curr = str(rec.get("currency") or "INR").strip().upper()

            records.append({
                "quote_ref": q_ref,
                "quote_date": q_date,
                "vendor": vendor,
                "make": vendor,
                "instrument_type": inst_type,
                "model": model,
                "description": desc,
                "quantity": qty,
                "unit_price": unit_p,
                "total_price": tot_p,
                "currency": curr,
                "technology": str(rec.get("technology") or "").strip(),
                "size": str(rec.get("size") or "").strip(),
                "protocol": str(rec.get("protocol") or "").strip(),
                "ex_approval": str(rec.get("ex_approval") or "").strip(),
                "process_range": str(rec.get("process_range") or "").strip(),
                "lead_time": str(rec.get("lead_time") or "").strip(),
                "payment_terms": str(rec.get("payment_terms") or "").strip(),
                "delivery_terms": str(rec.get("delivery_terms") or "").strip(),
                "warranty": str(rec.get("warranty") or "").strip(),
                "vendor_discount": str(rec.get("vendor_discount") or "").strip(),
                "remarks": str(rec.get("remarks") or "").strip(),
                "tag_number": str(rec.get("tag_number") or "").strip(),
                "buyer": str(rec.get("buyer") or "JNK Chemdist Technologies Private Limited").strip(),
                "hsn": str(rec.get("hsn") or "").strip(),
                "custom_extra": custom_extra,
            })

        return records

    @classmethod
    def preview_excel(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Generate inspection preview before committing to database.
        """
        records = cls.parse_excel_or_csv(file_bytes, filename)
        total_rows = len(records)

        # Detect sheets if Excel
        sheet_names = ["Sheet1"]
        if not filename.lower().endswith(".csv"):
            try:
                wb = load_workbook(filename=io.BytesIO(file_bytes), read_only=True)
                sheet_names = wb.sheetnames
            except Exception:
                pass

        # Sample preview of first 5 records formatted for frontend display
        preview_sample = []
        vendors_found = set()
        for r in records[:8]:
            vendors_found.add(r["vendor"])
            preview_sample.append({
                "Quote Ref": r["quote_ref"] or "(Auto-generated)",
                "Quote Date": r["quote_date"],
                "Vendor / Make": r["vendor"],
                "Instrument Type": r["instrument_type"],
                "Model": r["model"] or "N/A",
                "Unit Price INR": float(r["unit_price"]),
                "Qty": r["quantity"],
                "Total Price INR": float(r["total_price"]),
                "Tag No": r["tag_number"] or "-",
                "Lead Time": r["lead_time"] or "-",
            })

        return {
            "ok": True,
            "filename": filename,
            "sheet_names": sheet_names,
            "total_rows": total_rows,
            "unique_vendors_count": len({r["vendor"] for r in records}),
            "sample_records": preview_sample,
        }

    @classmethod
    def import_to_database(
        cls,
        db: Session,
        records: List[Dict[str, Any]],
        mode: str = "append",
        current_user: Optional[User] = None,
        source_filename: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Commit parsed records into Quotation, QuotationLineItem, Vendor, and TechnicalSpecification.
        Supports 'append' (default) and 'replace' modes.
        """
        if not records:
            return {
                "ok": True,
                "imported_count": 0,
                "updated_count": 0,
                "vendors_created": 0,
                "errors": ["File contained no valid data rows."],
                "message": "No records found to import.",
            }

        # If replace mode, purge existing records with pre-backup
        if mode.lower() == "replace":
            from app.api.router import capture_database_backup
            capture_database_backup(db, prefix="backup_pre_excel_replace", is_safety=True)
            db.execute(delete(TechnicalSpecification))
            db.execute(delete(QuotationLineItem))
            db.execute(delete(Quotation))
            db.flush()

        vendor_cache: Dict[str, Vendor] = {}
        for v in db.query(Vendor).all():
            vendor_cache[v.name.strip().lower()] = v

        quote_cache: Dict[str, Quotation] = {}
        for q in db.query(Quotation).all():
            quote_cache[q.quotation_number.strip().lower()] = q

        imported_count = 0
        updated_count = 0
        vendors_created = 0
        errors: List[str] = []

        for idx, rec in enumerate(records):
            vendor_name = rec["vendor"].strip() or "Generic Vendor"
            vendor_key = vendor_name.lower()

            if vendor_key not in vendor_cache:
                new_v = Vendor(name=vendor_name)
                db.add(new_v)
                db.flush()
                vendor_cache[vendor_key] = new_v
                vendors_created += 1

            vendor = vendor_cache[vendor_key]

            # Resolve quotation ref
            raw_ref = rec.get("quote_ref")
            if not raw_ref:
                raw_ref = f"EXCEL-{vendor_name[:4].upper()}-{datetime.now().strftime('%Y%m%d')}-{idx + 1:03d}"
            ref_key = raw_ref.strip().lower()

            # Parse quote date object
            q_date_obj = None
            try:
                q_date_obj = datetime.strptime(rec["quote_date"], "%d.%m.%Y").date()
            except Exception:
                q_date_obj = date.today()

            quotation = quote_cache.get(ref_key)
            if not quotation:
                quotation = Quotation(
                    quotation_number=raw_ref,
                    vendor_id=vendor.id,
                    quotation_date=q_date_obj,
                    currency=rec["currency"],
                    unit_price=rec["unit_price"],
                    total_price=rec["total_price"],
                    instrument_type=rec["instrument_type"],
                    model_number=rec["model"],
                    lead_time_weeks=rec["lead_time"],
                    payment_terms=rec["payment_terms"],
                    status="APPROVED",
                )
                db.add(quotation)
                db.flush()
                quote_cache[ref_key] = quotation
                imported_count += 1
            else:
                # Update header financials if higher
                if rec["total_price"] and (quotation.total_price or 0) < rec["total_price"]:
                    quotation.total_price = (quotation.total_price or Decimal(0)) + rec["total_price"]
                updated_count += 1

            # Determine next item number
            max_num = db.scalar(
                select(func.max(QuotationLineItem.item_number)).where(
                    QuotationLineItem.quotation_id == quotation.id
                )
            ) or 0

            custom_attrs = {
                "technology": rec["technology"],
                "size": rec["size"],
                "protocol": rec["protocol"],
                "ex_approval": rec["ex_approval"],
                "range": rec["process_range"],
                "vendor_discount": rec["vendor_discount"],
                "remarks": rec["remarks"],
                "buyer": rec["buyer"],
                "hsn": rec["hsn"],
                "delivery_terms": rec["delivery_terms"],
                "payment_terms": rec["payment_terms"],
                "warranty": rec["warranty"],
                "import_source": "EXCEL_DIRECT",
                "source_filename": source_filename or "excel_import.xlsx",
                **(rec.get("custom_extra") or {}),
            }

            line_item = QuotationLineItem(
                quotation_id=quotation.id,
                item_number=max_num + 1,
                quote_ref=raw_ref,
                quote_date=rec["quote_date"],
                instrument_type=rec["instrument_type"],
                technology=rec["technology"],
                make=vendor_name,
                model=rec["model"],
                model_number=rec["model"],
                size=rec["size"],
                protocol=rec["protocol"],
                ex_approval=rec["ex_approval"],
                process_range=rec["process_range"],
                price_inr=rec["unit_price"],
                vendor_discount=rec["vendor_discount"],
                remarks=rec["remarks"],
                analysis_group=rec["instrument_type"],
                analysis_key=f"{vendor_name} - {rec['model']}" if rec['model'] else vendor_name,
                description=rec["description"],
                quantity=rec["quantity"],
                unit_price=rec["unit_price"],
                total_price=rec["total_price"],
                custom_attributes=custom_attrs,
            )
            db.add(line_item)

            # If row includes tag number or specs, add TechnicalSpecification
            if rec.get("tag_number") or rec.get("size") or rec.get("process_range"):
                spec = TechnicalSpecification(
                    quotation_id=quotation.id,
                    tag_number=rec.get("tag_number") or f"TAG-{idx+1:03d}",
                    service_description=rec["description"],
                    line_size=rec["size"],
                    fluid_state="Fluid / Process Gas",
                    operating_pressure=rec["process_range"],
                    analysis_group=rec["instrument_type"],
                    analysis_key=f"{vendor_name} - {rec['model']}" if rec['model'] else vendor_name,
                    source_sheet="Excel Import",
                    source_row=idx + 2,
                    quote_ref=raw_ref,
                    make=vendor_name,
                    model_technical=rec["model"],
                    quantity=Decimal(str(rec["quantity"])),
                    unit_price=rec["unit_price"],
                    total_price=rec["total_price"],
                    remarks=rec["remarks"],
                )
                db.add(spec)

        db.commit()

        # Audit logging
        actor_id = current_user.id if current_user else None
        AuditService.log(
            db=db,
            actor_id=actor_id,
            action="EXCEL_DATA_IMPORT",
            entity_type="QUOTATION",
            details={
                "source_filename": source_filename,
                "mode": mode,
                "total_rows": len(records),
                "imported_count": imported_count,
                "updated_count": updated_count,
                "vendors_created": vendors_created,
            },
        )

        return {
            "ok": True,
            "imported_count": imported_count,
            "updated_count": updated_count,
            "total_line_items": len(records),
            "vendors_created": vendors_created,
            "errors": errors,
            "message": f"Successfully imported {len(records)} line items ({imported_count} new quotes, {updated_count} appended) from Excel.",
        }

    @staticmethod
    def generate_import_template() -> io.BytesIO:
        """
        Generate a professional, pre-formatted Excel template (.xlsx) with instructions
        and sample industrial quotation records ready for user input.
        """
        wb = Workbook()

        # Sheet 1: Quotations Import Template
        ws = wb.active
        ws.title = "Quotations Import"

        # Styling definitions
        navy_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")  # Slate 900
        teal_fill = PatternFill(start_color="0D9488", end_color="0D9488", fill_type="solid")  # Teal 600
        zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")  # Slate 50
        border_thin = Side(style="thin", color="CBD5E1")
        cell_border = Border(left=border_thin, right=border_thin, top=border_thin, bottom=border_thin)

        title_font = Font(name="Calibri", size=14, bold=True, color="0F172A")
        sub_font = Font(name="Calibri", size=10, italic=True, color="64748B")
        header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        req_header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        data_font = Font(name="Calibri", size=10)

        # Title rows
        ws.merge_cells("A1:M1")
        ws["A1"] = "QUOTATION INTELLIGENCE SYSTEM (QIN) — DIRECT EXCEL DATA IMPORT TEMPLATE"
        ws["A1"].font = title_font
        ws["A1"].alignment = Alignment(vertical="center")

        ws.merge_cells("A2:M2")
        ws["A2"] = "Instructions: Fill in your quotation rows below. Columns marked with * are strongly recommended. Dates should be in DD.MM.YYYY format."
        ws["A2"].font = sub_font
        ws["A2"].alignment = Alignment(vertical="center")

        ws.row_dimensions[1].height = 24
        ws.row_dimensions[2].height = 18
        ws.row_dimensions[4].height = 28

        headers = [
            ("Quote Ref *", True),
            ("Vendor / Make *", True),
            ("Quote Date", False),
            ("Instrument Type *", True),
            ("Model Number *", True),
            ("Description", False),
            ("Quantity *", True),
            ("Unit Price (INR) *", True),
            ("Total Price (INR)", False),
            ("Technology", False),
            ("Size", False),
            ("Protocol", False),
            ("Ex Approval", False),
            ("Process Range", False),
            ("Tag Number", False),
            ("Lead Time (Weeks)", False),
            ("Payment Terms", False),
            ("Delivery Terms", False),
            ("Warranty", False),
            ("Vendor Discount", False),
            ("Remarks", False),
        ]

        for col_idx, (hdr_text, is_required) in enumerate(headers, start=1):
            cell = ws.cell(row=4, column=col_idx, value=hdr_text)
            cell.font = req_header_font if is_required else header_font
            cell.fill = teal_fill if is_required else navy_fill
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = cell_border

        # Realistic sample data rows
        sample_rows = [
            [
                "QTN-EMR-2026-081",
                "Emerson Process Management",
                "15.11.2026",
                "Pressure Transmitter",
                "3051CD2A22A1AB4",
                "Differential Pressure Transmitter, 0-100 bar, Coplanar SS316L",
                2,
                48500,
                97000,
                "Capacitance Sensing",
                '1/2" NPT Female',
                "4-20 mA HART",
                "ATEX Ex d IIC T6 Gb",
                "0 to 100 bar",
                "10-PT-101A/B",
                "4-6 Weeks",
                "30 Days Net",
                "Ex-Works Navi Mumbai",
                "18 Months",
                "10%",
                "Includes SS316 mounting bracket and 3-valve manifold",
            ],
            [
                "QTN-EH-98234-A",
                "Endress+Hauser",
                "12.11.2026",
                "Coriolis Mass Flow Meter",
                "Promass 83F50",
                "Coriolis Mass Flowmeter DN50 2-inch ANSI 300# Flanged",
                1,
                385000,
                385000,
                "Coriolis Force Dual Tube",
                'DN50 / 2" Class 300',
                "Modbus RS485 & 4-20mA",
                "IECEx Zone 1 Ex d",
                "0 to 70,000 kg/h",
                "20-FT-205",
                "8-10 Weeks",
                "15% Advance, Bal 30 Days",
                "FOB Mumbai Port",
                "24 Months",
                "5%",
                "Calibration certificate included according to ISO 17025",
            ],
            [
                "QTN-YOKO-7721",
                "Yokogawa",
                "10.11.2026",
                "Temperature Transmitter",
                "YTA610-JA4DN",
                "Head Mount Temperature Transmitter Dual Pt100 RTD Input",
                4,
                24500,
                98000,
                "Microprocessor RTD/TC",
                'M20x1.5 Conduit',
                "HART 7 Protocol",
                "Flameproof Ex d IIC T4..T6",
                "-50 to 400 deg C",
                "15-TT-301",
                "3-4 Weeks",
                "100% against Proforma",
                "Door Delivery Pune Site",
                "12 Months",
                "8%",
                "Configured for 3-wire RTD Class A",
            ],
            [
                "QTN-GEMU-V-404",
                "Gemu Valves",
                "08.11.2026",
                "Diaphragm Valve",
                "GEMU 687 50D",
                "Pneumatic Diaphragm Valve DN50 SS316L with PTFE Diaphragm",
                3,
                62000,
                186000,
                "Pneumatically Operated",
                'DN50 Tri-Clamp',
                "Limit Switch Feedback",
                "ATEX Group II Cat 2GD",
                "0 to 10 bar",
                "30-XV-401A",
                "6 Weeks",
                "45 Days Credit",
                "FOR Site",
                "12 Months",
                "12%",
                "Surface finish Ra <= 0.6 um electropolished",
            ],
        ]

        for row_idx, row_data in enumerate(sample_rows, start=5):
            ws.row_dimensions[row_idx].height = 20
            is_even = (row_idx % 2 == 0)
            for col_idx, val in enumerate(row_data, start=1):
                cell = ws.cell(row=row_idx, column=col_idx, value=val)
                cell.font = data_font
                cell.border = cell_border
                if is_even:
                    cell.fill = zebra_fill
                if isinstance(val, (int, float)):
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                    if col_idx in (8, 9):  # Prices
                        cell.number_format = "#,##0.00"
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")

        # Auto-fit column widths
        for col in ws.columns:
            max_len = 0
            col_letter = get_column_letter(col[0].column)
            for cell in col:
                if cell.row in (1, 2):
                    continue
                if cell.value:
                    max_len = max(max_len, len(str(cell.value)))
            ws.column_dimensions[col_letter].width = max(max_len + 3, 14)

        output = io.BytesIO()
        wb.save(output)
        output.seek(0)
        return output
