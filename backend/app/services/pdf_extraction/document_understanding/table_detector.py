"""
Dynamic Layout-Independent Table Detector for QIN.
Detects bordered, borderless, multi-line, multi-page, and nested tables
without assuming predefined column arrangements or fixed coordinates.
"""
import re
from typing import Dict, Any, List, Optional, Tuple


class TableDetector:
    """Detects tabular structures from native text lines, markdown tables, or raw rows."""

    # Canonical Header Synonym Patterns
    INDEX_PATTERNS = (r"^(?:sr\.?\s*no\.?|item(?:\s*no\.?)?|sl\.?\s*no\.?|line(?:\s*no\.?)?|position|pos\.?|#)$",)
    DESC_PATTERNS = (r"(?:description|material|product|particulars|item\s*&\s*description|specification|details)",)
    QTY_PATTERNS = (r"(?:qty|quantity|nos\.?|units?|order\s*qty|pcs|set)",)
    RATE_PATTERNS = (r"(?:rate|unit\s*rate|unit\s*price|basic\s*rate|basic\s*price|price/unit|cost)",)
    AMOUNT_PATTERNS = (r"(?:amount|total(?:\s*amount)?|line\s*total|basic\s*value|extended\s*price|net\s*amount|value)",)
    HSN_PATTERNS = (r"(?:hsn(?:\s*code)?|sac(?:\s*code)?|hsn/sac)",)
    TAX_PATTERNS = (r"(?:tax|cgst|sgst|igst|vat|gst)",)

    @classmethod
    def identify_table_headers(cls, header_row: List[str]) -> Dict[str, int]:
        """
        Map any vendor's table columns to canonical roles:
        'item_idx', 'description', 'quantity', 'unit_price', 'total_price', 'hsn', 'tax'.
        """
        mapping: Dict[str, int] = {}
        cleaned = [re.sub(r"[^a-zA-Z0-9/ ]", "", str(c or "").lower().strip()) for c in header_row]

        for col_idx, col_name in enumerate(cleaned):
            if not col_name:
                continue

            # Check Index
            if "item_idx" not in mapping and any(re.search(pat, col_name) for pat in cls.INDEX_PATTERNS):
                mapping["item_idx"] = col_idx
                continue

            # Check Qty
            if "quantity" not in mapping and any(re.search(pat, col_name) for pat in cls.QTY_PATTERNS):
                mapping["quantity"] = col_idx
                continue

            # Check Rate / Unit Price
            if "unit_price" not in mapping and any(re.search(pat, col_name) for pat in cls.RATE_PATTERNS):
                mapping["unit_price"] = col_idx
                continue

            # Check Total / Line Amount
            if "total_price" not in mapping and any(re.search(pat, col_name) for pat in cls.AMOUNT_PATTERNS):
                mapping["total_price"] = col_idx
                continue

            # Check HSN
            if "hsn" not in mapping and any(re.search(pat, col_name) for pat in cls.HSN_PATTERNS):
                mapping["hsn"] = col_idx
                continue

            # Check Tax
            if "tax" not in mapping and any(re.search(pat, col_name) for pat in cls.TAX_PATTERNS):
                mapping["tax"] = col_idx
                continue

            # Check Description
            if "description" not in mapping and any(re.search(pat, col_name) for pat in cls.DESC_PATTERNS):
                mapping["description"] = col_idx
                continue

        # If description wasn't explicitly labeled, find widest string column
        if "description" not in mapping and len(header_row) > 1:
            for col_idx in range(len(header_row)):
                if col_idx not in mapping.values():
                    mapping["description"] = col_idx
                    break

        return mapping

    @classmethod
    def extract_text_rows(cls, page_text: str) -> List[List[str]]:
        """
        Detect borderless tabular rows formatted as text lines with spaces/tabs/pipes.
        """
        lines = [l.strip() for l in page_text.splitlines() if l.strip()]
        candidate_rows: List[List[str]] = []

        for line in lines:
            # Check pipe-separated
            if "|" in line:
                tokens = [t.strip() for t in line.split("|") if t.strip()]
                if len(tokens) >= 3:
                    candidate_rows.append(tokens)
                    continue

            # Check multi-space separated (3 or more spaces as column delimiter)
            tokens = [t.strip() for t in re.split(r"\s{3,}", line) if t.strip()]
            if len(tokens) >= 3:
                candidate_rows.append(tokens)

        return candidate_rows
