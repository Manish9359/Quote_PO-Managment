"""
Section Detector for QIN Intelligent Document Understanding.
Detects boundaries of key document sections:
- Vendor Information Header
- Client / Buyer Information
- Line Items Table
- Commercial Terms & Conditions
- Taxes & Financial Summary
"""
import re
from typing import Dict, Any, List, Optional


class SectionDetector:
    """Locates section headers and bounds within unstructured document text."""

    SECTION_PATTERNS = {
        "vendor_header": [
            r"^(?:[A-Z0-9\s&.,()\-]{3,60})\n+(?:plot|road|midc|street|tower|building|gstin|pan|cin|tel|email)",
            r"Supplier\s*Details|Vendor\s*Details|Supplier\s*Name",
        ],
        "buyer_details": [
            r"(?:Bill\s*To|Customer\s*Details|Buyer|Sold\s*To|Quotation\s*To|Kind\s*Attention|Attn:)",
        ],
        "line_items_table": [
            r"(?:Sr\.?\s*No\.?|Item\s*No\.?|Position|Line\s*No\.?|Sl\.?\s*No\.?)\s*(?:[|]|\n)\s*(?:Description|Material|Product|Particulars|Item\s*&\s*Description)",
            r"Product\s*No\.?\s*&\s*Description",
        ],
        "commercial_terms": [
            r"(?:Commercial\s*Terms(?:\s*&\s*Conditions)?|Terms\s*&\s*Conditions|General\s*Terms)",
        ],
        "financial_summary": [
            r"(?:Sub\s*Total|Total\s*Taxable|Basic\s*Price|Basic\s*Amount|Grand\s*Total|Net\s*Amount|Total\s*Amount)",
        ],
    }

    @classmethod
    def locate_sections(cls, text: str) -> Dict[str, Dict[str, Any]]:
        """Find line ranges and character offsets of identified sections."""
        results = {}
        for sec_name, patterns in cls.SECTION_PATTERNS.items():
            for pat in patterns:
                m = re.search(pat, text, re.IGNORECASE | re.MULTILINE)
                if m:
                    results[sec_name] = {
                        "matched_text": m.group(0),
                        "start_pos": m.start(),
                        "end_pos": m.end(),
                    }
                    break
        return results
