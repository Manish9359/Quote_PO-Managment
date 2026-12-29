"""
Canonical Header Matcher for QIN Dynamic Table Extraction.
Normalizes heterogeneous vendor table column terminology into standardized attributes:
- item_number
- description
- part_number / model
- manufacturer
- quantity
- unit (UOM)
- unit_price
- line_total
- hsn
- discount
- tax
"""
import re
from typing import Dict, Any, List, Optional


class HeaderMatcher:
    """Matches column headers using multi-pattern semantic dictionaries."""

    COLUMN_PATTERNS = {
        "item_number": [
            r"^(?:sr\.?\s*no\.?|item(?:\s*no\.?)?|sl\.?\s*no\.?|line(?:\s*no\.?)?|pos(?:ition)?|#)$",
        ],
        "description": [
            r"(?:description|item\s*description|material\s*(?:details|description)?|product(?:\s*description)?|particulars|specification|specs|technical\s*specification|details|item\s*&\s*description|item\s*name)",
        ],
        "model": [
            r"(?:model(?:\s*no\.?)?|part\s*no\.?|part\s*number|item\s*code|material\s*code|bom(?:\s*code)?)",
        ],
        "manufacturer": [
            r"(?:make|manufacturer|brand|mfr\.?|oem)",
        ],
        "quantity": [
            r"^(?:qty|quantity|nos\.?|units?|order\s*(?:qty|quantity|quantities)|ord\s*qty|billed\s*qty)$",
        ],
        "unit": [
            r"^(?:uom|unit|unit\s*of\s*measure|pkg)$",
        ],
        "unit_price": [
            r"(?:unit\s*rate|rate|unit\s*price|basic\s*rate|basic\s*price|price/unit|unit\s*cost|unit\s*value)",
        ],
        "discount": [
            r"(?:discount|disc(?:\.|\s*%)?|rebate)",
        ],
        "hsn": [
            r"(?:hsn(?:\s*code)?|sac(?:\s*code)?|hsn/sac|commodity\s*code)",
        ],
        "tax": [
            r"(?:tax|tax\s*amount|cgst|sgst|igst|vat|gst(?:\s*amount)?)",
        ],
        "line_total": [
            r"(?:amount|total(?:\s*amount)?|line\s*total|basic\s*value|extended\s*price|net\s*amount|total\s*price|item\s*total|value)",
        ],
    }

    @classmethod
    def match_column_role(cls, header_text: str) -> Optional[str]:
        """Classify a single column header into a canonical line item attribute."""
        clean = re.sub(r"[\r\n\t]+", " ", str(header_text or "")).strip().lower()
        clean = re.sub(r"[^a-z0-9/ %]", "", clean)

        for role, patterns in cls.COLUMN_PATTERNS.items():
            for pat in patterns:
                if re.search(pat, clean):
                    return role
        return None

    @classmethod
    def match_table_headers(cls, header_row: List[str]) -> Dict[str, int]:
        """Map all columns in a table row to canonical roles."""
        mapping: Dict[str, int] = {}
        for idx, col in enumerate(header_row):
            role = cls.match_column_role(col)
            if role and role not in mapping:
                mapping[role] = idx

        return mapping
