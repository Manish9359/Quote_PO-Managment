"""
Document Classifier for QIN Intelligent Document Understanding.
Classifies document type, transaction direction, layout archetypes,
and page-level physical composition (DIGITAL, SCANNED, MIXED, COMPLEX_LAYOUT).
"""
import re
from typing import Dict, Any, List, Tuple


class DocumentClassifier:
    """Classifies vendor documents dynamically without relying on fixed templates."""

    CLIENT_KEYWORDS = (
        "chemdist", "jnk chemdist", "chem dist", "chemdist process solutions",
        "jnk chemdist technologies", "plot no. j-174/1", "midc bhosari",
    )

    @classmethod
    def classify_document(cls, full_text: str, filename: str = "", p1_text: str = "") -> Dict[str, Any]:
        """
        Determine document type, direction, and layout characteristics.
        """
        p1 = p1_text or full_text[:3000]
        p1_lines = [l.strip().lower() for l in p1.splitlines() if l.strip()]
        p1_first_30 = " ".join(p1_lines[:30])
        fn_lower = filename.lower()

        doc_type = "Quotation"
        direction = "INCOMING_VENDOR_QUOTE"

        # Check for Purchase Order
        if (
            "purchase order" in fn_lower
            or "po no" in fn_lower
            or "p.o" in fn_lower
            or "purchase order" in p1_first_30
            or "po no." in p1_first_30
            or "purchase order no." in p1_first_30
        ):
            doc_type = "Purchase Order"
            if any(k in p1_first_30 for k in cls.CLIENT_KEYWORDS):
                direction = "OUTGOING_CLIENT_PO"
            else:
                direction = "INCOMING_CLIENT_PO"
        elif "proforma invoice" in p1_first_30 or "proforma" in fn_lower:
            doc_type = "Proforma Invoice"
            direction = "INCOMING_VENDOR_QUOTE"
        elif "estimate" in p1_first_30 or "estimate" in fn_lower:
            doc_type = "Estimate"
            direction = "INCOMING_VENDOR_QUOTE"
        elif "datasheet" in fn_lower or "data sheet" in p1_first_30:
            doc_type = "Technical Datasheet"
            direction = "TECHNICAL_SPECIFICATION"
        elif "commercial proposal" in p1_first_30 or "commercial offer" in p1_first_30:
            doc_type = "Commercial Offer"
            direction = "INCOMING_VENDOR_QUOTE"
        elif "price list" in p1_first_30 or "price schedule" in p1_first_30:
            doc_type = "Price Schedule"
            direction = "INCOMING_VENDOR_QUOTE"

        return {
            "document_type": doc_type,
            "transaction_direction": direction,
            "is_po": (doc_type == "Purchase Order"),
            "is_quote": (doc_type in ("Quotation", "Proforma Invoice", "Estimate", "Commercial Offer")),
        }

    @classmethod
    def detect_transaction_direction(cls, text: str, filename: str = "") -> str:
        """Helper to return transaction direction directly."""
        res = cls.classify_document(full_text=text, filename=filename)
        return res.get("transaction_direction", "INCOMING_VENDOR_QUOTE")

    @classmethod
    def classify_page(cls, page_dict: Dict[str, Any]) -> str:
        """
        Classify page into DIGITAL, SCANNED, MIXED, or COMPLEX_LAYOUT.
        """
        words = page_dict.get("word_count", 0)
        images = page_dict.get("image_count", 0)
        has_tables = page_dict.get("has_tables", False)
        blocks = page_dict.get("blocks", [])

        if words < 15 and images > 0:
            return "SCANNED"

        if words >= 15 and images > 0:
            # Check if text is mostly within images
            if words < 50 and images >= 2:
                return "MIXED"
            if has_tables and len(blocks) > 20:
                return "COMPLEX_LAYOUT"
            return "DIGITAL"

        if has_tables and len(blocks) > 15:
            return "COMPLEX_LAYOUT"

        if words >= 15:
            return "DIGITAL"

        return "UNKNOWN"
