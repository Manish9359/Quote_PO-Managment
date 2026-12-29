"""
Semantic Field Mapper for QIN Intelligent Quotation Intelligence.
Maps variant vendor terminology and spatial labels to canonical quotation attributes.
"""
import re
from typing import Dict, Any, Optional, List


class FieldMapper:
    """Resolves arbitrary vendor field labels into canonical quotation fields."""

    SYNONYM_DICTIONARY = {
        "quotation_number": [
            r"(?:Quotation\s*(?:Number|No\.?)|Quote\s*(?:Number|No\.?)|Offer\s*(?:Number|No\.?)|Ref(?:\s*No\.?)?|Reference(?:\s*No\.?)?|Estimate(?:\s*#|\s*No\.?)?|Proposal\s*(?:Number|No\.?)|PO\s*No\.?|Purchase\s*Order\s*No\.?)",
        ],
        "quotation_date": [
            r"(?:Quotation\s*Date|Quote\s*Date|Date\s*of\s*Offer|Estimate\s*Date|Proposal\s*Date|PO\s*Date|Purchase\s*Order\s*Date|\bDate\b)",
        ],
        "validity": [
            r"(?:Validity|Valid\s*Till|Validity\s*Period|Offer\s*Valid(?:ity)?|Price\s*Validity)",
        ],
        "delivery_terms": [
            r"(?:Price\s*Basis|Delivery\s*Basis|Incoterms?|Delivery\s*Terms?|Freight\s*Terms?)",
        ],
        "payment_terms": [
            r"(?:Payment\s*Terms?|Terms\s*of\s*Payment|\bPayment\b)",
        ],
        "warranty": [
            r"(?:Warranty\s*(?:Period|Terms?)?|Guarantee\s*(?:Period|Terms?)?|\bWarranty\b)",
        ],
        "delivery_period": [
            r"(?:Delivery\s*(?:Period|Time|Schedule)|Lead\s*Time|Dispatch\s*Period)",
        ],
    }

    @classmethod
    def match_field_name(cls, raw_label: str) -> Optional[str]:
        """Convert raw label text to canonical field name."""
        clean = re.sub(r"[^a-zA-Z0-9/ ]", "", raw_label).strip()
        for canonical, patterns in cls.SYNONYM_DICTIONARY.items():
            for pat in patterns:
                if re.search(pat, clean, re.IGNORECASE):
                    return canonical
        return None
