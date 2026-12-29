"""
Quotation Parser for QIN Intelligent Extraction Platform.
Coordinates layout-independent extraction across multiple vendor archetypes:
1. ChemDist Process Solutions Internal / Outgoing Purchase Order (e.g. PO 242502140)
2. Endress+Hauser Industrial Multi-Page Summary Table with Technical Annexure tag enrichment
3. SAP Business One ERP Purchase Orders & Technical Quotations
4. Vertical Multiline Item Cards (e.g. VJ Industries)
5. Standard Columnar Tabular Grids (e.g. Infinity Infotech)
6. Semi-Structured Key-Value Blocks
"""
from typing import Dict, Any, List, Optional, Tuple

from app.services.ocr.quote_po_agent import QuotePoAgent
from app.services.pdf_extraction.validation.financial_validator import FinancialValidator
from app.services.pdf_extraction.validation.specification_validator import SpecificationValidator


class QuotationParser:
    """Parses commercial and technical fields and line items across all layout archetypes."""

    @classmethod
    def parse_quotation(
        cls,
        raw_text: str,
        pages: List[Dict[str, Any]],
        filename: str = "",
        tables: List[Dict[str, Any]] = None,
        db_vendors: List[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Execute document layout analysis, entity resolution, and line item parsing.
        """
        # Run QuotePoAgent extraction
        agent_result = QuotePoAgent.process_document(
            raw_text=raw_text,
            pages=pages,
            filename=filename,
            tables=tables,
            db_vendors=db_vendors,
        )

        candidate_fields = agent_result.get("candidate_fields") or {}
        line_items = agent_result.get("line_items") or []
        agent_analysis = agent_result.get("agent_analysis") or {}

        # Fallback to dynamic layout-independent borderless table extraction if no items detected yet
        if not line_items:
            from app.services.pdf_extraction.document_understanding.table_detector import TableDetector
            from app.services.pdf_extraction.semantic.header_matcher import HeaderMatcher
            from app.services.pdf_extraction.normalizer import TextNormalizer

            text_rows = TableDetector.extract_text_rows(raw_text)
            if len(text_rows) >= 2:
                header_idx = -1
                header_mapping = {}
                for r_idx, r in enumerate(text_rows[:4]):
                    mapping = HeaderMatcher.match_table_headers(r)
                    if "description" in mapping and ("quantity" in mapping or "unit_price" in mapping or "line_total" in mapping):
                        header_idx = r_idx
                        header_mapping = mapping
                        break

                if header_idx != -1 and header_mapping:
                    for r_idx, row in enumerate(text_rows[header_idx + 1:], start=1):
                        desc = row[header_mapping["description"]] if "description" in header_mapping and header_mapping["description"] < len(row) else ""
                        if not desc or "total" in desc.lower() or "subtotal" in desc.lower() or "gst" in desc.lower():
                            continue
                        qty_str = row[header_mapping["quantity"]] if "quantity" in header_mapping and header_mapping["quantity"] < len(row) else "1"
                        rate_str = row[header_mapping["unit_price"]] if "unit_price" in header_mapping and header_mapping["unit_price"] < len(row) else "0"
                        total_str = row[header_mapping["line_total"]] if "line_total" in header_mapping and header_mapping["line_total"] < len(row) else "0"

                        qty = TextNormalizer.parse_float(qty_str, default=1.0)
                        rate = TextNormalizer.parse_float(rate_str, default=0.0)
                        tot = TextNormalizer.parse_float(total_str, default=round(qty * rate, 2))

                        line_items.append({
                            "item_number": r_idx,
                            "description": desc,
                            "quantity": qty,
                            "unit_price": rate,
                            "total_price": tot,
                            "page": 1,
                            "confidence_score": 0.88,
                        })

        # Extract structured engineering specifications
        technical_specs = SpecificationValidator.extract_specs_from_text(raw_text)

        # Validate financials
        subtotal_val = None
        tax_val = None
        grand_total_val = None

        if "taxable_amount" in candidate_fields:
            try:
                subtotal_val = float(str(candidate_fields["taxable_amount"]["value"]).replace(",", ""))
            except Exception:
                pass

        if "tax_amount" in candidate_fields:
            try:
                tax_val = float(str(candidate_fields["tax_amount"]["value"]).replace(",", ""))
            except Exception:
                pass

        if "total_price" in candidate_fields:
            try:
                grand_total_val = float(str(candidate_fields["total_price"]["value"]).replace(",", ""))
            except Exception:
                pass

        fin_validation = FinancialValidator.validate_financials(
            line_items=line_items,
            subtotal=subtotal_val,
            tax_total=tax_val,
            grand_total=grand_total_val,
        )

        return {
            "candidate_fields": candidate_fields,
            "line_items": line_items,
            "technical_specifications": technical_specs,
            "financial_validation": fin_validation,
            "agent_analysis": agent_analysis,
        }
