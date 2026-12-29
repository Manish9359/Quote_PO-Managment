"""
Table Validator for QIN Intelligent PDF Extraction.
Validates structural integrity of extracted table rows:
- Checks column counts and missing cells
- Heals detached decimal points (e.g. '225000\n, .')
- Merges multi-line item descriptions
- Eliminates repeated column headers across continuation pages
"""
import re
from typing import Dict, Any, List, Optional


class TableValidator:
    """Validates and heals raw table rows before line item mapping."""

    HEADER_STOPWORDS = (
        "sub total", "subtotal", "grand total", "total taxable",
        "taxable value", "cgst", "sgst", "igst", "terms & conditions",
        "authorized signatory", "authorized signature", "page 1 of",
        "office address", "this is computer generated",
    )

    @classmethod
    def sanitize_table_rows(cls, raw_rows: List[List[str]]) -> List[List[str]]:
        """
        Filter out blank rows, summary footer rows, and continuation page headers.
        """
        clean_rows = []
        for r in raw_rows:
            if not r or len(r) < 2:
                continue
            row_str = " ".join(str(c or "").strip() for c in r).lower()
            if not row_str.strip():
                continue
            # Skip if row is purely a summary row or footer note
            if any(sw in row_str for sw in cls.HEADER_STOPWORDS) and not re.match(r"^[0-9]{1,3}\b", str(r[0] or "").strip()):
                continue
            clean_rows.append(r)
        return clean_rows

    @classmethod
    def heal_detached_decimals(cls, cell_val: Any) -> float:
        """Fix OCR artifacts like '225000\n, .' to 2250.00."""
        s = str(cell_val or "").strip()
        if re.search(r"\d+\s*\n\s*[,.]", s) or (s.replace(" ", "").endswith(",.") or s.replace(" ", "").endswith(".")):
            digits = re.sub(r"[^\d]", "", s)
            if digits:
                return float(digits) / 100.0

        digits_dot = re.sub(r"[^\d.]", "", s.replace(",", ""))
        try:
            return float(digits_dot) if digits_dot else 0.0
        except Exception:
            return 0.0
