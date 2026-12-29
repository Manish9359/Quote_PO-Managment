"""
AI-Powered Semantic Extraction Engine for Vendor Quotations.
Understands heterogeneous vendor layouts, terminologies, and table formats
by semantic context, cell data types, column relationships, and mathematical reconciliation.
Produces the canonical standardized quotation schema without fixed vendor templates.
"""
import re
import json
import logging
from decimal import Decimal
from typing import Dict, Any, List, Optional, Tuple, Union

from app.core.config import settings

logger = logging.getLogger("AiSemanticExtractor")


class AiSemanticExtractor:
    """
    Vendor-Independent AI Semantic Extraction Engine.
    Transforms arbitrary OCR outputs into the standardized quotation schema.
    """

    # Semantic terminology clusters for column understanding
    TERMINOLOGY_CLUSTERS = {
        "serial_number": [
            "sr no", "sr.", "sl no", "sl.", "item no", "item #", "s.no", "line no",
            "pos", "position", "#", "item", "seq no"
        ],
        "item_code": [
            "item code", "material code", "product code", "part no", "part number",
            "model no", "code", "cat no", "article no", "order code", "identification no",
            "drawing no", "ref code"
        ],
        "item_description": [
            "description", "particulars", "item details", "material description",
            "item description", "product name", "item name", "service details",
            "specification", "item & description", "model/description", "scope of work",
            "product description", "equipment description", "details of goods"
        ],
        "hsn_code": [
            "hsn", "hsn/sac", "sac", "hsn code", "sac code", "commodity code",
            "tariff heading", "chapter heading"
        ],
        "quantity": [
            "qty", "quantity", "quantities", "qnty", "billed qty", "order qty",
            "invoiced qty", "req qty", "tot qty", "dispatch qty"
        ],
        "unit": [
            "uom", "unit", "unit of measure", "measure", "pkg", "packaging",
            "pack", "per", "basis"
        ],
        "unit_rate": [
            "unit rate", "rate", "unit price", "basic rate", "basic price",
            "price/unit", "price per unit", "unit cost", "rate/unit", "ex-works price",
            "list price", "rate (inr)", "unit rate (inr)", "rate rs.", "price"
        ],
        "discount": [
            "discount", "disc", "disc %", "discount %", "discount amount", "rebate",
            "less discount", "trade discount", "special discount"
        ],
        "taxable_amount": [
            "taxable amount", "taxable value", "assessable value", "net taxable"
        ],
        "gst_rate": [
            "gst %", "gst rate", "tax %", "tax rate", "vat %", "igst %", "cgst %",
            "sgst %", "gst rate %"
        ],
        "cgst_amount": [
            "cgst", "cgst amount", "central gst", "cgst rs", "cgst value"
        ],
        "sgst_amount": [
            "sgst", "sgst amount", "state gst", "sgst rs", "sgst value", "utgst"
        ],
        "igst_amount": [
            "igst", "igst amount", "integrated gst", "igst rs", "igst value"
        ],
        "line_amount": [
            "amount", "total amount", "line amount", "total", "net amount",
            "total value", "basic value", "item total", "line total", "extended price",
            "amount (inr)", "value (inr)", "amount rs.", "net value", "value"
        ],
    }

    KNOWN_UNITS = {
        "nos", "no", "nos.", "no.", "set", "sets", "pcs", "pc", "pieces",
        "units", "unit", "mtr", "meter", "meters", "kg", "kgs", "lot",
        "lumpsum", "ls", "ea", "each", "box", "boxes", "roll", "rolls",
        "pack", "pkts", "pairs", "drum", "bundle"
    }

    SUMMARY_STOPWORDS = {
        "subtotal", "sub total", "total", "grand total", "net total",
        "round off", "freight", "transport", "packing", "forwarding",
        "cgst", "sgst", "igst", "vat", "gst payable", "tax payable",
        "terms & conditions", "authorized signatory", "e. & o.e.",
        "thanking you", "bank details", "payment terms"
    }

    # -------------------------------------------------------------------------
    # PUBLIC ENTRY POINT
    # -------------------------------------------------------------------------
    @classmethod
    def extract_semantic_quotation(
        cls,
        ocr_result: Dict[str, Any],
        filename: str = "",
        db_vendors: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Execute vendor-independent AI Semantic Extraction.
        Understands layout, column terminology, item grids, and reconciles financials.
        Returns the standardized schema.
        """
        full_text = ocr_result.get("full_text") or ocr_result.get("markdown_text") or ""
        pages = ocr_result.get("pages") or []
        tables = ocr_result.get("tables") or []
        engine_used = ocr_result.get("engine") or "MultiEngine-Consensus"

        # 1. Document Structure & Entity Recognition
        vendor_details = cls._extract_vendor_details(full_text, pages, filename, db_vendors)
        quotation_details = cls._extract_quotation_details(full_text, pages, filename)

        # 2. Semantic Table & Line Item Extraction
        items = cls._extract_items_semantically(tables, pages, full_text, vendor_details.get("vendor_name"))

        # 3. Financial Summary Extraction
        summary = cls._extract_summary_semantics(full_text, items)

        # 4. Assemble Initial Standardized Structure
        source_pages = [p.get("page_number", idx + 1) for idx, p in enumerate(pages)] if pages else [1]
        raw_doc = {
            "vendor_details": vendor_details,
            "quotation_details": quotation_details,
            "items": items,
            "summary": summary,
            "extraction_metadata": {
                "source_pages": source_pages,
                "confidence": 0.0,
                "requires_review": False,
                "review_reasons": [],
                "engine_used": engine_used,
            },
        }

        # 5. Deterministic Validation & Reconciliation Engine
        validated_doc = cls._validate_and_reconcile(raw_doc)

        # 6. Optional LLM refinement if configured and review required
        if settings.AI_SEMANTIC_ENABLED and settings.LLM_PROVIDER not in ("none", "local"):
            if validated_doc["extraction_metadata"]["requires_review"]:
                validated_doc = cls._refine_with_llm_if_available(validated_doc, full_text)

        return validated_doc

    # -------------------------------------------------------------------------
    # CONTEXTUAL DATA INTERPRETATION & NUMERIC NORMALIZATION
    # -------------------------------------------------------------------------
    @classmethod
    def normalize_number(cls, raw: Any) -> Optional[float]:
        """
        Normalize numbers across international and regional formats:
        - 1,000.00
        - 1000.00
        - 1.000,00 (European)
        - ₹ 1,00,000.00 (Indian)
        - Rs. 1,000/-
        """
        if raw is None:
            return None
        if isinstance(raw, (int, float)):
            return float(raw)

        s = str(raw).strip()
        if not s or s.lower() in ("na", "nil", "-", "--", "null", "none"):
            return None

        # Remove currency symbols and whitespace
        s = re.sub(r"[₹$€£\s]", "", s)
        s = re.sub(r"^(?:rs\.?|inr|usd|eur)[\s:.-]*", "", s, flags=re.IGNORECASE)
        s = re.sub(r"/-\s*$", "", s)

        # European decimal check: 1.250,50 -> 1250.50
        if re.search(r"^\d{1,3}(?:\.\d{3})+,\d{2}$", s):
            s = s.replace(".", "").replace(",", ".")
        elif re.search(r"^\d+,\d{2}$", s) and "." not in s:
            s = s.replace(",", ".")
        else:
            # Standard Indian/US: remove comma grouping
            s = s.replace(",", "")

        # Extract numeric core
        m = re.search(r"[-+]?\d*\.?\d+", s)
        if m:
            try:
                return float(m.group(0))
            except ValueError:
                return None
        return None

    @classmethod
    def parse_percentage(cls, raw: Any) -> Optional[float]:
        """Extract percentage value (e.g. '18%', 'GST @ 18%', '5 %')."""
        if raw is None:
            return None
        if isinstance(raw, (int, float)):
            val = float(raw)
            return val if val <= 100 else None

        s = str(raw).strip()
        m = re.search(r"(\d+(?:\.\d+)?)\s*%", s)
        if m:
            try:
                return float(m.group(1))
            except ValueError:
                pass

        # Try standalone float if within typical tax/discount bounds
        num = cls.normalize_number(raw)
        if num is not None and 0 <= num <= 50:
            return num
        return None

    # -------------------------------------------------------------------------
    # SEMANTIC COLUMN MAPPING & CONTEXT DISAMBIGUATION
    # -------------------------------------------------------------------------
    @classmethod
    def map_columns_semantically(
        cls,
        header_row: List[str],
        sample_rows: List[List[Any]],
    ) -> Dict[str, int]:
        """
        Dynamically understand table columns by considering:
        1. Column header text
        2. Context of nearby columns
        3. Sample cell values across rows
        4. Data types (text, integer, float, currency)
        5. Mathematical relationships (e.g. C1 * C2 == C3)
        """
        mapping: Dict[str, int] = {}
        col_count = len(header_row)
        clean_headers = [
            re.sub(r"[\r\n\t]+", " ", str(h or "")).strip().lower()
            for h in header_row
        ]

        # Step 1: Preliminary semantic classification using similarity to clusters
        scores: Dict[int, Dict[str, float]] = {idx: {} for idx in range(col_count)}

        for col_idx, h_text in enumerate(clean_headers):
            h_clean = re.sub(r"[^a-z0-9/ %]", "", h_text)

            for concept, keywords in cls.TERMINOLOGY_CLUSTERS.items():
                for kw in keywords:
                    if h_clean == kw:
                        scores[col_idx][concept] = max(scores[col_idx].get(concept, 0), 1.0)
                    elif re.search(rf"\b{re.escape(kw)}\b", h_clean):
                        scores[col_idx][concept] = max(scores[col_idx].get(concept, 0), 0.85)
                    elif kw in h_clean:
                        scores[col_idx][concept] = max(scores[col_idx].get(concept, 0), 0.70)

        # Step 2: Contextual Disambiguation with Cell Values
        # Check "Nos" / "No." dilemma
        for col_idx, h_text in enumerate(clean_headers):
            if any(w in h_text for w in ("nos", "no.", "no", "units", "unit")):
                cell_values = [str(r[col_idx]).strip() for r in sample_rows if col_idx < len(r) and str(r[col_idx]).strip()]
                numeric_cells = [cls.normalize_number(v) for v in cell_values]
                numeric_count = sum(1 for n in numeric_cells if n is not None)
                unit_strings_count = sum(1 for v in cell_values if v.lower() in cls.KNOWN_UNITS)

                # If majority of cells are unit words (e.g. "Nos", "Set", "Pcs") -> it is UNIT
                if unit_strings_count >= max(1, len(cell_values) // 2):
                    scores[col_idx]["unit"] = 0.95
                    scores[col_idx].pop("quantity", None)
                # If cells are numeric (e.g. 1, 2, 5, 100) -> check if there's already a quantity column
                elif numeric_count >= max(1, len(cell_values) // 2):
                    # Check if another column is explicitly "qty" or "quantity"
                    has_explicit_qty = any(
                        scores[c].get("quantity", 0) >= 0.85 and c != col_idx
                        for c in range(col_count)
                    )
                    if has_explicit_qty:
                        scores[col_idx]["unit"] = 0.80
                        scores[col_idx].pop("quantity", None)
                    else:
                        scores[col_idx]["quantity"] = 0.90
                        scores[col_idx].pop("unit", None)

        # Check "Value" / "Amount" dilemma (Rate vs Line Total)
        for col_idx, h_text in enumerate(clean_headers):
            if "rate" in h_text and "total" not in h_text:
                scores[col_idx]["unit_rate"] = 0.95
                scores[col_idx].pop("line_amount", None)
            elif any(w in h_text for w in ("amount", "total", "line amount", "net amount", "total value")):
                scores[col_idx]["line_amount"] = 0.95
                scores[col_idx].pop("unit_rate", None)

        # Check "GST" / "Discount" dilemma (% vs Amount)
        for col_idx, h_text in enumerate(clean_headers):
            if "gst" in h_text or "tax" in h_text:
                if "%" in h_text or "rate" in h_text:
                    scores[col_idx]["gst_rate"] = 0.95
                else:
                    scores[col_idx]["tax_amount"] = 0.85
            if "disc" in h_text or "discount" in h_text:
                if "%" in h_text:
                    scores[col_idx]["discount_percentage"] = 0.95
                else:
                    scores[col_idx]["discount_amount"] = 0.85

        # Step 3: Mathematical Cross-Correlation Across Candidate Numeric Columns
        # Verify if Col_A * Col_B ≈ Col_C
        numeric_col_indices = []
        for col_idx in range(col_count):
            cells = [cls.normalize_number(r[col_idx]) for r in sample_rows if col_idx < len(r)]
            valid_nums = [n for n in cells if n is not None and n > 0]
            if len(valid_nums) >= max(1, len(sample_rows) // 3):
                numeric_col_indices.append(col_idx)

        for ca in numeric_col_indices:
            for cb in numeric_col_indices:
                if ca == cb:
                    continue
                for cc in numeric_col_indices:
                    if cc in (ca, cb):
                        continue
                    # Test match: ca * cb ≈ cc across sample rows
                    matches = 0
                    tested = 0
                    for row in sample_rows:
                        if max(ca, cb, cc) >= len(row):
                            continue
                        va = cls.normalize_number(row[ca])
                        vb = cls.normalize_number(row[cb])
                        vc = cls.normalize_number(row[cc])
                        if va and vb and vc:
                            tested += 1
                            if abs((va * vb) - vc) < max(2.0, vc * 0.02):
                                matches += 1

                    if tested >= 1 and matches >= max(1, tested * 0.6):
                        # Strong mathematical evidence!
                        # The one with smaller integer-like numbers is likely quantity
                        avg_a = sum(cls.normalize_number(r[ca]) or 0 for r in sample_rows) / max(1, len(sample_rows))
                        avg_b = sum(cls.normalize_number(r[cb]) or 0 for r in sample_rows) / max(1, len(sample_rows))
                        qty_col = ca if avg_a <= avg_b else cb
                        rate_col = cb if qty_col == ca else ca
                        tot_col = cc

                        scores[qty_col]["quantity"] = max(scores[qty_col].get("quantity", 0), 0.98)
                        scores[rate_col]["unit_rate"] = max(scores[rate_col].get("unit_rate", 0), 0.98)
                        scores[tot_col]["line_amount"] = max(scores[tot_col].get("line_amount", 0), 0.98)

        # Step 4: Greedy 1-to-1 Assignment based on highest confidence
        assigned_cols = set()
        for concept in (
            "quantity", "unit_rate", "line_amount", "item_description",
            "serial_number", "hsn_code", "item_code", "unit",
            "discount", "discount_amount", "discount_percentage",
            "gst_rate", "cgst_amount", "sgst_amount", "igst_amount",
            "taxable_amount"
        ):
            best_col = None
            best_score = 0.50
            for col_idx in range(col_count):
                if col_idx in assigned_cols:
                    continue
                score = scores[col_idx].get(concept, 0.0)
                if score > best_score:
                    best_score = score
                    best_col = col_idx

            if best_col is not None:
                mapping[concept] = best_col
                assigned_cols.add(best_col)

        return mapping

    # -------------------------------------------------------------------------
    # INTELLIGENT ROW EXTRACTION & MULTILINE HEALING
    # -------------------------------------------------------------------------
    @classmethod
    def _extract_items_semantically(
        cls,
        tables: List[Dict[str, Any]],
        pages: List[Dict[str, Any]],
        full_text: str,
        vendor_name: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Extract items while resolving:
        - Multiline descriptions (continuation rows without new serial/numbers)
        - Multi-page continuation
        - Missing serial numbers
        - Borderless tables
        """
        items: List[Dict[str, Any]] = []

        if tables:
            for t_idx, tbl in enumerate(tables):
                rows = tbl.get("rows") or []
                if not rows:
                    continue

                if tbl.get("headers"):
                    headers = tbl.get("headers")
                    data_rows = rows
                elif len(rows) >= 2:
                    headers = [str(c) for c in rows[0]]
                    data_rows = rows[1:]
                else:
                    headers = [str(c) for c in rows[0]]
                    data_rows = rows

                # Find semantic column map
                col_map = cls.map_columns_semantically(headers, data_rows[:6])

                # If primary fields not detected, try analyzing row 0 as headers
                if "item_description" not in col_map and ("unit_rate" not in col_map and "line_amount" not in col_map):
                    if len(rows) >= 2:
                        col_map = cls.map_columns_semantically([str(c) for c in rows[0]], rows[1:6])
                        data_rows = rows[1:]

                # Process data rows
                cls._parse_table_rows_into_items(data_rows, col_map, items, vendor_name, tbl.get("page", 1))

        # Fallback: Borderless table extraction from text streams if no items found
        if not items:
            cls._extract_borderless_items_from_text(full_text, items, vendor_name)

        return items

    @classmethod
    def _parse_table_rows_into_items(
        cls,
        data_rows: List[List[Any]],
        col_map: Dict[str, int],
        items: List[Dict[str, Any]],
        vendor_name: Optional[str],
        source_page: int,
    ) -> None:
        """Process rows with multiline continuation healing and field mapping."""
        last_item: Optional[Dict[str, Any]] = None

        desc_col = col_map.get("item_description", 1 if len(data_rows[0]) > 1 else 0)
        qty_col = col_map.get("quantity")
        rate_col = col_map.get("unit_rate")
        tot_col = col_map.get("line_amount")
        code_col = col_map.get("item_code")
        hsn_col = col_map.get("hsn_code")
        unit_col = col_map.get("unit")
        sr_col = col_map.get("serial_number")
        disc_col = col_map.get("discount") or col_map.get("discount_amount")
        disc_pct_col = col_map.get("discount_percentage")
        gst_pct_col = col_map.get("gst_rate")
        cgst_col = col_map.get("cgst_amount")
        sgst_col = col_map.get("sgst_amount")
        igst_col = col_map.get("igst_amount")

        for r_idx, row in enumerate(data_rows):
            if not row or not any(str(c).strip() for c in row):
                continue

            row_str = " ".join(str(c).strip() for c in row).lower()

            # Skip header repeats on multi-page tables
            if any(h in row_str for h in ("description", "particulars", "unit price", "rate", "basic rate")):
                if not any(cls.normalize_number(c) for c in row):
                    continue

            # Skip summary stopword rows
            if any(sw in row_str for sw in cls.SUMMARY_STOPWORDS):
                continue

            desc_val = str(row[desc_col]).strip() if desc_col < len(row) and row[desc_col] is not None else ""
            qty_val = cls.normalize_number(row[qty_col]) if qty_col is not None and qty_col < len(row) else None
            rate_val = cls.normalize_number(row[rate_col]) if rate_col is not None and rate_col < len(row) else None
            tot_val = cls.normalize_number(row[tot_col]) if tot_col is not None and tot_col < len(row) else None

            # Detect Serial Number
            sr_val = None
            if sr_col is not None and sr_col < len(row):
                m_sr = re.search(r"^\s*(\d{1,4})\s*$", str(row[sr_col] or "").strip())
                if m_sr:
                    sr_val = int(m_sr.group(1))

            # MULTILINE DESCRIPTION HEALING:
            # If no new serial, no qty, and no rate, but desc text exists -> continuation of previous item
            is_continuation = (
                sr_val is None
                and qty_val is None
                and rate_val is None
                and tot_val is None
                and bool(desc_val)
                and last_item is not None
            )

            if is_continuation:
                last_item["item_description"] = f"{last_item['item_description']} {desc_val}".strip()
                continue

            # Must have at least a description or a price to form an item
            if not desc_val and rate_val is None and tot_val is None:
                continue

            # Mathematical rate/total healing
            if rate_val is None and tot_val is not None and (qty_val or 1) > 0:
                rate_val = round(tot_val / (qty_val or 1), 2)
            elif tot_val is None and rate_val is not None:
                tot_val = round((qty_val or 1) * rate_val, 2)

            # Additional fields
            code_val = str(row[code_col]).strip() if code_col is not None and code_col < len(row) and row[code_col] else None
            hsn_val = str(row[hsn_col]).strip() if hsn_col is not None and hsn_col < len(row) and row[hsn_col] else None
            if hsn_val:
                hsn_clean = re.sub(r"[^\d]", "", hsn_val)
                hsn_val = hsn_clean if len(hsn_clean) in (4, 6, 8) else hsn_val

            unit_val = str(row[unit_col]).strip() if unit_col is not None and unit_col < len(row) and row[unit_col] else None
            if not unit_val and qty_col is not None and qty_col < len(row):
                # Check if unit was embedded in qty cell (e.g. '5 Nos' or '2 Set')
                raw_qty_str = str(row[qty_col])
                m_u = re.search(r"\b(nos|no|set|sets|pcs|meters|mtr|kgs?|lot|each)\b", raw_qty_str, re.IGNORECASE)
                if m_u:
                    unit_val = m_u.group(1).title()

            disc_val = cls.normalize_number(row[disc_col]) if disc_col is not None and disc_col < len(row) else None
            disc_pct = cls.parse_percentage(row[disc_pct_col]) if disc_pct_col is not None and disc_pct_col < len(row) else None
            gst_pct = cls.parse_percentage(row[gst_pct_col]) if gst_pct_col is not None and gst_pct_col < len(row) else None
            cgst_val = cls.normalize_number(row[cgst_col]) if cgst_col is not None and cgst_col < len(row) else None
            sgst_val = cls.normalize_number(row[sgst_col]) if sgst_col is not None and sgst_col < len(row) else None
            igst_val = cls.normalize_number(row[igst_col]) if igst_col is not None and igst_col < len(row) else None

            # Calculate field confidences
            field_confidences = {
                "item_description": 0.95 if desc_val else 0.50,
                "quantity": 0.95 if qty_val is not None else 0.70,
                "unit_rate": 0.95 if rate_val is not None else 0.60,
                "line_amount": 0.95 if tot_val is not None else 0.60,
            }
            item_conf = round(sum(field_confidences.values()) / len(field_confidences), 2)

            item_obj = {
                "serial_number": sr_val or (len(items) + 1),
                "item_code": code_val,
                "item_description": desc_val or "Instrumentation Item",
                "hsn_code": hsn_val,
                "quantity": qty_val or 1.0,
                "unit": unit_val or "Nos",
                "unit_rate": rate_val or 0.0,
                "discount_percentage": disc_pct,
                "discount_amount": disc_val,
                "taxable_amount": tot_val,
                "gst_percentage": gst_pct,
                "cgst_amount": cgst_val,
                "sgst_amount": sgst_val,
                "igst_amount": igst_val,
                "line_amount": tot_val or 0.0,
                "confidence": item_conf,
                "field_confidences": field_confidences,
                "provenance": {
                    "source_page": source_page,
                    "raw_text": desc_val,
                },
            }
            items.append(item_obj)
            last_item = item_obj

    @classmethod
    def _extract_borderless_items_from_text(
        cls,
        text: str,
        items: List[Dict[str, Any]],
        vendor_name: Optional[str],
    ) -> None:
        """Extract items from borderless or unstructured tabular text."""
        # Pattern matching item lines:
        # e.g.: 1. Pressure Transmitter 90261010 2 Nos 85,000.00 1,70,000.00
        line_pat = re.compile(
            r"^\s*([0-9]{1,3})\.?\s+([A-Za-z0-9\s/_\-().,]{4,100}?)\s+(?:([0-9]{4,8})\s+)?([0-9]{1,6})\s*(nos|set|pcs|mtr|kgs?)?\s+([0-9,]+\.[0-9]{2})\s+([0-9,]+\.[0-9]{2})",
            re.MULTILINE | re.IGNORECASE,
        )

        for m in line_pat.finditer(text):
            sr = int(m.group(1))
            desc = m.group(2).strip()
            hsn = m.group(3)
            qty = cls.normalize_number(m.group(4)) or 1.0
            unit = m.group(5) or "Nos"
            rate = cls.normalize_number(m.group(6)) or 0.0
            tot = cls.normalize_number(m.group(7)) or round(qty * rate, 2)

            if any(it["serial_number"] == sr for it in items):
                continue

            items.append({
                "serial_number": sr,
                "item_code": None,
                "item_description": desc,
                "hsn_code": hsn,
                "quantity": qty,
                "unit": unit.title(),
                "unit_rate": rate,
                "discount_percentage": None,
                "discount_amount": None,
                "taxable_amount": tot,
                "gst_percentage": None,
                "cgst_amount": None,
                "sgst_amount": None,
                "igst_amount": None,
                "line_amount": tot,
                "confidence": 0.88,
                "field_confidences": {
                    "item_description": 0.90,
                    "quantity": 0.90,
                    "unit_rate": 0.90,
                    "line_amount": 0.90,
                },
                "provenance": {
                    "source_page": 1,
                    "raw_text": desc,
                },
            })

    # -------------------------------------------------------------------------
    # ENTITY & QUOTATION DETAILS EXTRACTION
    # -------------------------------------------------------------------------
    @classmethod
    def _extract_vendor_details(
        cls,
        text: str,
        pages: List[Dict[str, Any]],
        filename: str,
        db_vendors: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """Extract vendor name, address, GSTIN, and contact details."""
        vendor_name = None
        vendor_address = None
        gst_number = None
        contact_person = None
        contact_email = None
        contact_phone = None

        p1_text = pages[0]["text"] if pages else text[:2500]

        # 1. Match against known vendors in DB
        if db_vendors:
            for v in db_vendors:
                v_name = v.get("name", "")
                if v_name and v_name.lower() in p1_text.lower():
                    vendor_name = v_name
                    gst_number = v.get("gstin")
                    contact_person = v.get("contact_person")
                    contact_email = v.get("contact_email")
                    contact_phone = v.get("contact_phone")
                    vendor_address = v.get("address")
                    break

        # 2. Extract GSTIN from text (15-character Indian format)
        if not gst_number:
            gst_matches = re.findall(r"\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b", text)
            if gst_matches:
                # Exclude client GSTIN (ChemDist 27AAHCC4876E1ZH)
                cand_gstins = [g for g in gst_matches if "AAHCC4876" not in g]
                if cand_gstins:
                    gst_number = cand_gstins[0]

        # 3. Vendor Name heuristic
        if not vendor_name:
            m_v = re.search(r"(?:Vendor|Supplier|From|Manufactured\s*by)[\s:.-]*\n*([A-Za-z0-9\s&().,]{4,60})", p1_text, re.IGNORECASE)
            if m_v:
                cand = m_v.group(1).splitlines()[0].strip()
                if cand and not any(w in cand.lower() for w in ("chemdist", "purchase", "order", "invoice", "date")):
                    vendor_name = cand

        if not vendor_name and "endress" in p1_text.lower():
            vendor_name = "Endress+Hauser (India) Pvt. Ltd."
        elif not vendor_name and "v j industries" in p1_text.lower():
            vendor_name = "V J Industries"
        elif not vendor_name and "rotork" in p1_text.lower():
            vendor_name = "Rotork Controls India Pvt. Ltd."

        # 4. Contact details extraction
        m_cp = re.search(r"Contact\s*Person[\s:.-]*\n*([A-Za-z\s.]{3,40})", p1_text, re.IGNORECASE)
        if m_cp:
            cand_cp = m_cp.group(1).splitlines()[0].strip()
            if cand_cp and not any(w in cand_cp.lower() for w in ("email", "phone", "mob", "@", "chemdist", "jnk")):
                contact_person = cand_cp

        if not contact_person and text:
            # Check closing sign-off: Yours Truly / With Regards / Thanking You \n [For <Vendor>]\n <Contact Person> (Mobile...
            m_sign_person = re.search(
                r"(?:Yours\s+Truly|With\s+Regards|Thanking\s+You)[\s,]*\n+(?:(?:For|for)\s+[A-Za-z0-9\s&.,()\-]+\.?\s*\n+)?([A-Za-z\s.]{3,35})(?:\s*\(Mobile|\n|\Z)",
                text,
                re.IGNORECASE
            )
            if m_sign_person:
                cand_p = m_sign_person.group(1).strip()
                if cand_p and len(cand_p) > 2 and not any(w in cand_p.lower() for w in ("chemdist", "jnk", "email", "@", "purchase", "order", "authorized", "signatory")):
                    contact_person = cand_p

        # Check link_emails across pages first (e.g. mailto: links in PDF annotations)
        doc_link_emails: List[str] = []
        if pages:
            for p in pages:
                for le in p.get("link_emails", []):
                    if le and le not in doc_link_emails and not any(cd in le.lower() for cd in ("chemdist", "jnkchemdist")):
                        doc_link_emails.append(le)

        # Targeted email extraction
        labeled_mail = re.search(
            r"(?:Email|E-mail|Mail|Contact\s*Email|Email\s*ID)[\s:.-]*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})",
            p1_text,
            re.IGNORECASE
        )
        if labeled_mail and not any(cd in labeled_mail.group(1).lower() for cd in ("chemdist", "jnkchemdist")):
            contact_email = labeled_mail.group(1).strip()
        elif doc_link_emails:
            contact_email = doc_link_emails[0]
        else:
            all_emails = re.findall(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})", text or p1_text)
            valid_emails = [e.strip() for e in all_emails if not any(cd in e.lower() for cd in ("chemdist", "jnkchemdist"))]
            if valid_emails:
                if contact_person:
                    person_parts = [p.lower() for p in contact_person.split() if len(p) > 2]
                    named_match = next((e for e in valid_emails if any(p in e.lower() for p in person_parts)), None)
                    if named_match:
                        contact_email = named_match
                if not contact_email:
                    non_generic = [e for e in valid_emails if not re.match(r"^(?:info|contact|support|help|sales|admin|mail)@", e, re.IGNORECASE)]
                    contact_email = non_generic[0] if non_generic else valid_emails[0]

        m_ph = re.search(r"(?:Mob(?:ile)?|Phone|Tel|Contact\s*No)[\s:.-]*\n*([+\d\s\-]{10,16})", p1_text, re.IGNORECASE)
        if m_ph:
            contact_phone = m_ph.group(1).strip()
        elif text:
            m_ph_all = re.search(r"(?:Mob(?:ile)?|Phone|Tel|Contact\s*No)[\s:.-]*\n*([+\d\s\-]{10,16})", text, re.IGNORECASE)
            if m_ph_all:
                contact_phone = m_ph_all.group(1).strip()

        return {
            "vendor_name": vendor_name,
            "vendor_address": vendor_address,
            "gst_number": gst_number,
            "contact_details": {
                "contact_person": contact_person,
                "email": contact_email,
                "phone": contact_phone,
            } if any((contact_person, contact_email, contact_phone)) else None,
        }

    @classmethod
    def _extract_quotation_details(
        cls,
        text: str,
        pages: List[Dict[str, Any]],
        filename: str,
    ) -> Dict[str, Any]:
        """Extract quotation number, date, validity, payment terms, and delivery terms."""
        p1_text = pages[0]["text"] if pages else text[:2500]

        # Quotation Number
        quote_num = None
        m_q = re.search(
            r"(?:Quotation\s*(?:No\.?|Number)|Quote\s*(?:Ref|No\.?)|Offer\s*(?:No\.?|Number)|Ref\s*No\.?)[\s:.-]*([A-Za-z0-9/_-]{3,40})",
            p1_text,
            re.IGNORECASE,
        )
        if not m_q and text:
            m_q = re.search(
                r"(?:Quotation\s*(?:No\.?|Number)|Quote\s*(?:Ref|No\.?)|Offer\s*(?:No\.?|Number)|Ref\s*No\.?)[\s:.-]*([A-Za-z0-9/_-]{3,40})",
                text,
                re.IGNORECASE,
            )
        if m_q:
            quote_num = m_q.group(1).strip()

        # Date
        quote_date = None
        m_d = re.search(
            r"(?:Date|Quotation\s*Date|Quote\s*Date|Offer\s*Date)[\s:.-]*([0-9]{1,2}[./\-][0-9]{1,2}[./\-][0-9]{2,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{2,4})",
            p1_text,
            re.IGNORECASE,
        )
        if not m_d and text:
            m_d = re.search(
                r"(?:Date|Quotation\s*Date|Quote\s*Date|Offer\s*Date)[\s:.-]*([0-9]{1,2}[./\-][0-9]{1,2}[./\-][0-9]{2,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{2,4})",
                text,
                re.IGNORECASE,
            )
        if m_d:
            quote_date = m_d.group(1).strip()

        # Validity
        validity = None
        m_val = re.search(
            r"(?:Validity|Valid\s*Till|Price\s*Validity)[\s:.-]*([0-9]{1,3}\s*Days?|[0-9]{1,2}[./\-][0-9]{1,2}[./\-][0-9]{2,4}|[0-9]{1,2}\s*(?:Weeks?|Months?))",
            text,
            re.IGNORECASE,
        )
        if m_val:
            validity = m_val.group(1).strip()

        # Payment terms
        payment_terms = None
        m_pay = re.search(
            r"(?:Payment\s*Terms?|Terms\s*of\s*Payment)[\s:.-]*([^\n]+(?:\n[^\n]+){0,2})",
            text,
            re.IGNORECASE,
        )
        if m_pay:
            lines = [l.strip() for l in m_pay.group(1).splitlines() if l.strip()]
            if lines:
                payment_terms = lines[0]

        # Delivery terms
        delivery_terms = None
        m_del = re.search(
            r"(?:Delivery\s*Terms?|Price\s*Basis|Incoterms?|Freight\s*Terms?)[\s:.-]*([^\n]+)",
            text,
            re.IGNORECASE,
        )
        if m_del:
            delivery_terms = m_del.group(1).strip()

        return {
            "quotation_number": quote_num,
            "quotation_date": quote_date,
            "validity": validity,
            "reference_number": None,
            "currency": "INR" if ("rs" in text.lower() or "inr" in text.lower() or "₹" in text) else "INR",
            "payment_terms": payment_terms,
            "delivery_terms": delivery_terms,
        }

    @classmethod
    def _extract_summary_semantics(
        cls,
        text: str,
        items: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Extract subtotal, discount, taxes, and grand total."""
        subtotal = None
        total_discount = None
        total_taxable_amount = None
        total_gst = None
        round_off = None
        grand_total = None

        m_sub = re.search(r"(?:Sub\s*Total|Taxable\s*Amount|Basic\s*Amount|Total\s*Basic)[\s:.-]*([0-9,]+\.[0-9]{2})", text, re.IGNORECASE)
        if m_sub:
            subtotal = cls.normalize_number(m_sub.group(1))

        m_gt = re.search(r"(?:Grand\s*Total|Total\s*Amount|Final\s*Amount|Net\s*Payable)[\s:.-]*([0-9,]+\.[0-9]{2})", text, re.IGNORECASE)
        if m_gt:
            grand_total = cls.normalize_number(m_gt.group(1))

        m_gst = re.search(r"(?:Total\s*GST|Total\s*Tax|GST\s*Amount|Tax\s*Amount)[\s:.-]*([0-9,]+\.[0-9]{2})", text, re.IGNORECASE)
        if m_gst:
            total_gst = cls.normalize_number(m_gst.group(1))

        # Reconcile subtotal from items if not printed
        calculated_subtotal = round(sum(it.get("line_amount") or 0.0 for it in items), 2)
        if subtotal is None and calculated_subtotal > 0:
            subtotal = calculated_subtotal

        total_taxable_amount = subtotal

        return {
            "subtotal": subtotal,
            "total_discount": total_discount or 0.0,
            "total_taxable_amount": total_taxable_amount,
            "total_gst": total_gst or 0.0,
            "round_off": round_off or 0.0,
            "grand_total": grand_total or round((subtotal or 0.0) + (total_gst or 0.0), 2),
        }

    # -------------------------------------------------------------------------
    # VALIDATION ENGINE & RECONCILIATION
    # -------------------------------------------------------------------------
    @classmethod
    def _validate_and_reconcile(cls, doc: Dict[str, Any]) -> Dict[str, Any]:
        """
        Validate extracted values and identify variances without force-altering numbers.
        1. Quantity × Unit Rate ≈ Line Amount
        2. Sum(Line Amounts) ≈ Subtotal
        3. CGST + SGST or IGST ≈ Total GST
        4. Subtotal + Taxes - Discounts ≈ Grand Total
        """
        items = doc.get("items") or []
        summary = doc.get("summary") or {}
        metadata = doc.get("extraction_metadata") or {}
        review_reasons = []

        # 1. Item-level math verification
        calc_subtotal = 0.0
        for it in items:
            q = float(it.get("quantity") or 1.0)
            r = float(it.get("unit_rate") or 0.0)
            amt = float(it.get("line_amount") or 0.0)
            disc = float(it.get("discount_amount") or 0.0)
            exp_amt = round((q * r) - disc, 2)

            calc_subtotal += amt

            if abs(exp_amt - amt) > 2.0 and r > 0 and amt > 0:
                review_reasons.append(
                    f"Item #{it.get('serial_number')}: Line amount ({amt:,.2f}) differs from Qty ({q}) × Rate ({r:,.2f}) [Expected: {exp_amt:,.2f}]."
                )
                it["field_confidences"]["line_amount"] = 0.60
                it["confidence"] = 0.70

        # 2. Subtotal verification
        calc_subtotal = round(calc_subtotal, 2)
        printed_subtotal = summary.get("subtotal")

        if printed_subtotal is not None and abs(calc_subtotal - printed_subtotal) > 2.0:
            review_reasons.append(
                f"Sum of items ({calc_subtotal:,.2f}) differs from subtotal ({printed_subtotal:,.2f})."
            )

        # 3. Grand total verification
        tot_gst = float(summary.get("total_gst") or 0.0)
        tot_disc = float(summary.get("total_discount") or 0.0)
        printed_gt = summary.get("grand_total")
        base_sub = printed_subtotal if printed_subtotal is not None else calc_subtotal
        expected_gt = round(base_sub + tot_gst - tot_disc, 2)

        if printed_gt is not None and abs(expected_gt - printed_gt) > 2.0:
            review_reasons.append(
                f"Calculated total ({expected_gt:,.2f}) differs from printed grand total ({printed_gt:,.2f})."
            )

        # 4. Entity completeness check
        vendor_details = doc.get("vendor_details") or {}
        if not vendor_details.get("vendor_name"):
            review_reasons.append("Vendor name could not be identified with certainty.")

        quote_details = doc.get("quotation_details") or {}
        if not quote_details.get("quotation_number"):
            review_reasons.append("Quotation number could not be determined.")

        # 5. Calculate overall calibrated confidence
        item_confs = [it.get("confidence", 0.8) for it in items]
        avg_item_conf = (sum(item_confs) / len(item_confs)) if item_confs else 0.70

        doc_conf = round(
            (0.35 * avg_item_conf)
            + (0.35 * (1.0 if not review_reasons else 0.75))
            + (0.15 * (1.0 if vendor_details.get("vendor_name") else 0.50))
            + (0.15 * (1.0 if quote_details.get("quotation_number") else 0.50)),
            2
        )

        review_threshold = getattr(settings, "SEMANTIC_REVIEW_THRESHOLD", 0.85)
        requires_review = bool(review_reasons) or (doc_conf < review_threshold)

        metadata["confidence"] = doc_conf
        metadata["requires_review"] = requires_review
        metadata["review_reasons"] = review_reasons
        metadata["review_threshold"] = review_threshold

        return doc

    # -------------------------------------------------------------------------
    # OPTIONAL LLM REFINEMENT
    # -------------------------------------------------------------------------
    @classmethod
    def _refine_with_llm_if_available(cls, doc: Dict[str, Any], full_text: str) -> Dict[str, Any]:
        """
        Optional tier: If an external or local LLM (Ollama, Gemini, OpenAI) is configured,
        query it to resolve ambiguous fields while preserving deterministic validation.
        """
        try:
            from app.services.pdf_extraction.semantic.llm_semantic_adapter import LlmSemanticAdapter
            llm_res = LlmSemanticAdapter.query_llm(full_text)
            if llm_res and isinstance(llm_res, dict):
                # Enrich missing vendor details
                v_llm = llm_res.get("vendor_details") or {}
                v_cur = doc.get("vendor_details") or {}
                if not v_cur.get("vendor_name") and v_llm.get("vendor_name"):
                    v_cur["vendor_name"] = v_llm["vendor_name"]
                if not v_cur.get("gst_number") and v_llm.get("gst_number"):
                    v_cur["gst_number"] = v_llm["gst_number"]

                # Enrich missing quotation details
                q_llm = llm_res.get("quotation_details") or {}
                q_cur = doc.get("quotation_details") or {}
                if not q_cur.get("quotation_number") and q_llm.get("quotation_number"):
                    q_cur["quotation_number"] = q_llm["quotation_number"]
                if not q_cur.get("quotation_date") and q_llm.get("quotation_date"):
                    q_cur["quotation_date"] = q_llm["quotation_date"]

                # If no items were extracted locally, adopt LLM items
                if not doc.get("items") and llm_res.get("items"):
                    doc["items"] = llm_res["items"]

                # Re-validate with enriched information
                return cls._validate_and_reconcile(doc)
        except Exception as e:
            logger.debug(f"LLM refinement error: {e}")

        return doc
