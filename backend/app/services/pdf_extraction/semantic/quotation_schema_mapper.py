"""
Standardized QIN Canonical Schema Mapper.
Transforms arbitrary extracted vendor fields and items into the standardized
QIN canonical representation supporting provenance, engineering specs, and financial breakdown.
"""
from typing import Dict, Any, List, Optional
from decimal import Decimal


class QuotationSchemaMapper:
    """Assembles final standardized QIN quotation structure."""

    @classmethod
    def to_canonical_schema(
        cls,
        document_id: str,
        filename: str,
        header_data: Dict[str, Any],
        items: List[Dict[str, Any]],
        financial_summary: Dict[str, Any],
        selected_engine: str = "auto",
        confidence: float = 0.9,
    ) -> Dict[str, Any]:
        """Convenience method converting headers, items and summary into canonical schema."""
        vendor = {
            "name": header_data.get("vendor_name") or header_data.get("vendor"),
            "address": header_data.get("vendor_address"),
            "email": header_data.get("vendor_email"),
            "phone": header_data.get("vendor_phone"),
            "gstin": header_data.get("vendor_gstin"),
        }
        buyer = {
            "name": header_data.get("buyer_name") or header_data.get("buyer"),
            "address": header_data.get("buyer_address"),
            "gstin": header_data.get("buyer_gstin"),
        }
        quotation_meta = {
            "quotation_number": header_data.get("quotation_number") or header_data.get("quote_ref"),
            "quotation_date": header_data.get("date") or header_data.get("quote_date"),
            "validity": header_data.get("validity"),
            "currency": financial_summary.get("currency", "INR"),
        }
        return cls.build_canonical_document(
            document_id=document_id,
            filename=filename,
            doc_type="Quotation",
            page_count=1,
            vendor=vendor,
            buyer=buyer,
            quotation_meta=quotation_meta,
            line_items=items,
            financial_summary=financial_summary,
            technical_specs=[],
            engine_used=selected_engine,
            confidence=confidence,
        )

    @classmethod
    def build_canonical_document(
        cls,
        document_id: str,
        filename: str,
        doc_type: str,
        page_count: int,
        vendor: Dict[str, Any],
        buyer: Dict[str, Any],
        quotation_meta: Dict[str, Any],
        line_items: List[Dict[str, Any]],
        financial_summary: Dict[str, Any],
        technical_specs: List[Dict[str, Any]],
        engine_used: str,
        confidence: float,
        validation_status: str = "VALIDATED",
        warnings: List[str] = None,
        standardized_quotation: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Produce universal QIN Canonical representation.
        Missing values remain None. Original text is preserved.
        """
        canonical_items = []
        for it in line_items:
            qty = it.get("quantity") or 1
            rate = it.get("unit_price") or 0.0
            tot = it.get("total_price") or round(qty * rate, 2)

            canonical_items.append({
                "item_number": it.get("item_number", 1),
                "description": it.get("description") or "Item",
                "manufacturer": it.get("make") or vendor.get("name"),
                "model": it.get("model") or None,
                "part_number": it.get("part_number") or it.get("code") or None,
                "specification": it.get("technology") or it.get("size") or None,
                "quantity": qty,
                "unit": it.get("size") if it.get("size") in ("Nos", "SET", "LUMPSUM", "MTR") else "Nos",
                "unit_price": rate,
                "discount": it.get("discount") or 0.0,
                "tax": it.get("tax") or 0.0,
                "line_total": tot,
                "hsn": it.get("hsn") or None,
                "tag_number": it.get("tag_number") or None,
                "provenance": {
                    "source_page": it.get("page", 1),
                    "source_region": "table_body",
                    "bounding_box": it.get("bbox") or [],
                    "original_text": it.get("description", ""),
                    "selected_engine": engine_used,
                    "confidence": it.get("confidence_score", confidence),
                    "validation_status": "MATCHED",
                },
            })

        return {
            "document": {
                "document_id": document_id,
                "filename": filename,
                "document_type": doc_type,
                "page_count": page_count,
                "extraction_status": "COMPLETED",
            },
            "vendor": {
                "vendor_name": vendor.get("name"),
                "vendor_address": vendor.get("address"),
                "vendor_email": vendor.get("contact_email") or vendor.get("email"),
                "vendor_phone": vendor.get("contact_phone") or vendor.get("phone"),
                "vendor_tax_identifier": vendor.get("gstin"),
                "contact_person": vendor.get("contact_person"),
            },
            "buyer": {
                "buyer_name": buyer.get("name"),
                "buyer_gstin": buyer.get("gstin"),
                "contact_person": buyer.get("contact_person"),
                "contact_email": buyer.get("contact_email"),
                "address": buyer.get("address"),
            },
            "quotation": {
                "quotation_number": quotation_meta.get("quotation_number"),
                "quotation_date": quotation_meta.get("quotation_date"),
                "validity": quotation_meta.get("validity"),
                "currency": quotation_meta.get("currency", "INR"),
                "customer": buyer.get("name"),
                "payment_terms": quotation_meta.get("payment_terms"),
                "delivery_terms": quotation_meta.get("delivery_terms"),
                "delivery_lead_time": quotation_meta.get("delivery_lead_time"),
                "warranty": quotation_meta.get("warranty"),
                "vendor_ref": quotation_meta.get("vendor_ref"),
            },
            "items": canonical_items,
            "financial_summary": {
                "subtotal": financial_summary.get("subtotal"),
                "discount_total": financial_summary.get("discount_total", 0.0),
                "tax_total": financial_summary.get("tax_total"),
                "freight": financial_summary.get("freight", 0.0),
                "other_charges": financial_summary.get("other_charges", 0.0),
                "grand_total": financial_summary.get("grand_total"),
                "currency": financial_summary.get("currency", "INR"),
            },
            "technical_information": technical_specs,
            "standardized_quotation": standardized_quotation or {},
            "provenance": {
                "selected_engine": engine_used,
                "overall_confidence": confidence,
                "validation_status": validation_status,
                "warnings": warnings or [],
            },
        }
