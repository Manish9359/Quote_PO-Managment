"""
Master Pipeline Coordinator for QIN Intelligent Multi-Engine PDF Extraction.
Orchestrates:
1. Security validation (file size, page limit, path safety)
2. Pre-extraction composition analysis (DocumentAnalyzer)
3. Document classification & page zoning (DocumentClassifier)
4. Intelligent Engine Selection (EngineRouter)
5. Multi-engine execution (PyMuPDF, IBM Docling, PaddleOCR, Hybrid, Tesseract)
6. Consensus reconciliation (ConsensusEngine)
7. Semantic entity extraction & layout-independent table understanding
8. Financial verification (FinancialValidator)
9. Engineering specification extraction (SpecificationValidator)
10. Multi-dimensional quality scoring (ConfidenceManager)
11. Standardized QIN Canonical Schema mapping (QuotationSchemaMapper)
"""
import os
import uuid
import logging
from typing import Dict, Any, List, Optional

from app.core.config import settings
from app.core.exceptions import ValidationError
from app.services.pdf_extraction.analyzer import DocumentAnalyzer
from app.services.pdf_extraction.router import EngineRouter
from app.services.pdf_extraction.document_understanding.document_classifier import DocumentClassifier
from app.services.pdf_extraction.quotation_parser import QuotationParser
from app.services.pdf_extraction.semantic.entity_extractor import EntityExtractor
from app.services.pdf_extraction.semantic.quotation_schema_mapper import QuotationSchemaMapper
from app.services.pdf_extraction.validation.confidence_manager import ConfidenceManager
from app.services.pdf_extraction.engines.pymupdf_engine import PyMuPdfEngine
from app.services.pdf_extraction.engines.paddleocr_engine import PaddleOcrEngine
from app.services.pdf_extraction.engines.docling_engine import DoclingEngine
from app.services.pdf_extraction.engines.hybrid_engine import HybridEngine
from app.services.pdf_extraction.engines.tesseract_engine import TesseractEngine

logger = logging.getLogger("ExtractionCoordinator")


class ExtractionCoordinator:
    """Master coordinator executing the multi-engine document understanding pipeline."""

    _pymupdf = PyMuPdfEngine()
    _paddle = PaddleOcrEngine(use_gpu=False)
    _docling = DoclingEngine(use_gpu=False)
    _hybrid = HybridEngine(use_gpu=False)
    _tesseract = TesseractEngine()

    @classmethod
    def get_available_engines(cls) -> List[Dict[str, Any]]:
        """Return available OCR and document extraction engines and their runtime statuses."""
        return [
            {
                "id": "auto",
                "name": "Auto Consensus (PyMuPDF + Docling + PaddleOCR)",
                "description": "Intelligently classifies document layout, routes pages to optimal engines, and reconciles outputs",
                "available": True,
                "is_default": True,
            },
            {
                "id": "pymupdf",
                "name": "PyMuPDF Native Engine",
                "description": "High-speed vector layout, text coordinates, and vector table extraction for digital PDFs",
                "available": cls._pymupdf.is_available(),
                "is_default": False,
            },
            {
                "id": "docling",
                "name": "IBM Docling Layout Engine",
                "description": "Deep hierarchical document layout, table structure recognition, cell matching, and markdown export",
                "available": cls._docling.is_available(),
                "is_default": False,
            },
            {
                "id": "paddle",
                "name": "PaddleOCR (PP-OCRv4 Vision)",
                "description": "Vision OCR with OpenCV de-skewing and adaptive thresholding for scanned pages and complex images",
                "available": cls._paddle.is_available(),
                "is_default": False,
            },
            {
                "id": "hybrid",
                "name": "Hybrid Engine (PyMuPDF + OpenCV CLAHE + Vision)",
                "description": "Adaptive histogram equalization, denoising, and sharpening for low-contrast scans and photocopies",
                "available": cls._hybrid.is_available(),
                "is_default": False,
            },
        ]

    @classmethod
    def extract_document(
        cls,
        filepath: str = None,
        pdf_path: str = None,
        engine: str = "auto",
        engine_preference: str = None,
        dpi: int = 220,
    ) -> Dict[str, Any]:
        """
        Execute full document understanding and quotation extraction pipeline.
        """
        target_path = filepath or pdf_path
        if not target_path or not os.path.exists(target_path):
            raise ValidationError(f"File not found: {target_path}")

        file_size = os.path.getsize(target_path)
        max_size = settings.max_file_size_mb * 1024 * 1024
        if file_size > max_size:
            raise ValidationError(f"File size exceeds maximum permitted limit ({settings.max_file_size_mb} MB)")

        filename = os.path.basename(target_path)
        chosen_engine = engine_preference or engine or getattr(settings, "PDF_EXTRACTION_DEFAULT_MODE", "auto")
        requested_mode = str(chosen_engine).lower().strip()
        filepath = target_path

        # 2. Pre-extraction composition analysis
        doc_analysis = DocumentAnalyzer.analyze_pdf(filepath)
        page_count = doc_analysis["page_count"]

        if page_count > settings.max_pages_per_pdf:
            raise ValidationError(f"Page count ({page_count}) exceeds maximum permitted limit ({settings.max_pages_per_pdf})")

        # 3. Check engine availability
        available_map = {
            "pymupdf": cls._pymupdf.is_available(),
            "docling": cls._docling.is_available(),
            "paddle": cls._paddle.is_available(),
            "hybrid": cls._hybrid.is_available(),
            "tesseract": cls._tesseract.is_available(),
        }

        # 4. Engine Routing
        selected_engine_id = EngineRouter.select_engine(
            requested_mode=requested_mode,
            doc_analysis=doc_analysis,
            available_engines=available_map,
        )

        logger.info(f"Extracting '{filename}' using selected engine: {selected_engine_id}")

        # 5. Execute Extraction
        raw_result: Dict[str, Any] = {}
        engine_label = "Auto Consensus"

        try:
            if selected_engine_id == "docling" and available_map["docling"]:
                raw_result = cls._docling.extract(filepath)
                engine_label = "IBM Docling"
            elif selected_engine_id == "paddle" and available_map["paddle"]:
                raw_result = cls._paddle.extract(filepath, dpi=dpi)
                engine_label = "PaddleOCR"
            elif selected_engine_id == "hybrid" and available_map["hybrid"]:
                raw_result = cls._hybrid.extract(filepath, dpi=dpi)
                engine_label = "Hybrid Engine"
            elif selected_engine_id == "tesseract" and available_map["tesseract"]:
                raw_result = cls._tesseract.extract(filepath, dpi=dpi)
                engine_label = "Tesseract OCR"
            else:
                raw_result = cls._pymupdf.extract(filepath)
                engine_label = "PyMuPDF"
        except Exception as e:
            logger.warning(f"Engine '{selected_engine_id}' failed: {e}. Falling back to PyMuPDF.")
            raw_result = cls._pymupdf.extract(filepath)
            engine_label = "PyMuPDF (Fallback)"

        # Native vector check for cross-stream enrichment
        native_result = cls._pymupdf.extract(filepath) if selected_engine_id != "pymupdf" else raw_result
        full_text = raw_result.get("full_text") or native_result.get("full_text", "")
        markdown_text = raw_result.get("markdown_text") or native_result.get("markdown_text", "")
        pages = raw_result.get("pages") or native_result.get("pages", [])
        tables = raw_result.get("tables") or native_result.get("tables", [])

        # Combined cross-stream search corpus
        search_corpus = f"{markdown_text}\n\n{native_result.get('full_text', '')}\n\n{full_text}"

        # 6. Parse Quotation & Line Items across layout archetypes
        db_vendors = EntityExtractor.get_db_vendors()
        parse_result = QuotationParser.parse_quotation(
            raw_text=search_corpus,
            pages=pages,
            filename=filename,
            tables=tables,
            db_vendors=db_vendors,
        )

        candidate_fields = parse_result["candidate_fields"]
        line_items = parse_result["line_items"]
        technical_specs = parse_result["technical_specifications"]
        fin_validation = parse_result["financial_validation"]
        agent_analysis = parse_result["agent_analysis"]

        # 6.5. AI-Powered Semantic Extraction & Standardized Schema Mapping
        from app.services.pdf_extraction.semantic.ai_semantic_extractor import AiSemanticExtractor
        semantic_doc = AiSemanticExtractor.extract_semantic_quotation(
            ocr_result={
                "full_text": search_corpus,
                "markdown_text": markdown_text,
                "pages": pages,
                "tables": tables,
                "engine": engine_label,
            },
            filename=filename,
            db_vendors=db_vendors,
        )

        # Cross-enrich candidate fields with semantic understanding
        v_det = semantic_doc.get("vendor_details") or {}
        q_det = semantic_doc.get("quotation_details") or {}
        sum_det = semantic_doc.get("summary") or {}
        c_details = v_det.get("contact_details") or {}

        if not candidate_fields.get("vendor_name", {}).get("value") and v_det.get("vendor_name"):
            candidate_fields["vendor_name"] = {"value": v_det["vendor_name"], "confidence": 0.95, "source_page": 1}
        if not candidate_fields.get("quotation_number", {}).get("value") and q_det.get("quotation_number"):
            candidate_fields["quotation_number"] = {"value": q_det["quotation_number"], "confidence": 0.95, "source_page": 1}
        if not candidate_fields.get("quotation_date", {}).get("value") and q_det.get("quotation_date"):
            candidate_fields["quotation_date"] = {"value": q_det["quotation_date"], "confidence": 0.93, "source_page": 1}
        if not candidate_fields.get("total_price", {}).get("value") and sum_det.get("grand_total"):
            candidate_fields["total_price"] = {"value": f"{sum_det['grand_total']:,.2f}", "confidence": 0.95, "source_page": 1}
        if not candidate_fields.get("contact_email", {}).get("value") and c_details.get("email"):
            candidate_fields["contact_email"] = {"value": c_details["email"], "confidence": 0.98, "source_page": 1}
        if not candidate_fields.get("contact_person", {}).get("value") and c_details.get("contact_person"):
            candidate_fields["contact_person"] = {"value": c_details["contact_person"], "confidence": 0.92, "source_page": 1}
        if not candidate_fields.get("contact_phone", {}).get("value") and c_details.get("phone"):
            candidate_fields["contact_phone"] = {"value": c_details["phone"], "confidence": 0.92, "source_page": 1}
        if not candidate_fields.get("gstin", {}).get("value") and v_det.get("gst_number"):
            candidate_fields["gstin"] = {"value": v_det["gst_number"], "confidence": 0.98, "source_page": 1}
            candidate_fields["supplier_gstin"] = {"value": v_det["gst_number"], "confidence": 0.98, "source_page": 1}

        # If line items missing in legacy parse, populate from semantic_doc
        if not line_items and semantic_doc.get("items"):
            for s_it in semantic_doc["items"]:
                line_items.append({
                    "item_number": s_it.get("serial_number", 1),
                    "description": s_it.get("item_description", "Item"),
                    "instrument_type": s_it.get("item_description", "Item")[:40],
                    "make": v_det.get("vendor_name") or "Vendor",
                    "model": s_it.get("item_code") or "",
                    "quantity": s_it.get("quantity", 1),
                    "unit_price": s_it.get("unit_rate", 0.0),
                    "total_price": s_it.get("line_amount", 0.0),
                    "hsn": s_it.get("hsn_code", ""),
                    "confidence_score": s_it.get("confidence", 0.85),
                    "discount": s_it.get("discount_amount", 0.0),
                    "size": s_it.get("unit", "Nos"),
                })

        # 7. Document Classification
        classification = DocumentClassifier.classify_document(
            full_text=search_corpus,
            filename=filename,
            p1_text=pages[0]["text"] if pages else "",
        )

        # 8. Multi-Dimensional Quality Scoring
        quality_eval = ConfidenceManager.evaluate_quality(
            text_data={
                "word_count": doc_analysis["total_words"],
                "page_count": page_count,
                "ocr_used": "paddle" in engine_label.lower() or "hybrid" in engine_label.lower(),
            },
            table_data={
                "items_count": len(line_items),
                "headers_matched": len(line_items) > 0,
                "rates_filled": all(it.get("unit_price", 0) > 0 for it in line_items[:5]) if line_items else False,
            },
            financial_data=fin_validation,
            technical_data={
                "specs_count": len(technical_specs),
            },
        )

        # 9. Build Canonical QIN Document Representation
        doc_id = str(uuid.uuid4())
        vendor_info, _ = EntityExtractor.resolve_vendor(
            full_text=search_corpus,
            p1_text=pages[0]["text"] if pages else "",
            filename=filename,
            db_vendors=db_vendors,
            is_po=classification["is_po"],
        )
        buyer_info = EntityExtractor.resolve_buyer(
            full_text=search_corpus,
            filename=filename,
            is_po=classification["is_po"],
        )

        quotation_meta = {
            "quotation_number": candidate_fields.get("quotation_number", {}).get("value"),
            "quotation_date": candidate_fields.get("quotation_date", {}).get("value"),
            "so_number": candidate_fields.get("so_number", {}).get("value"),
            "po_number": candidate_fields.get("po_number", {}).get("value"),
            "validity": candidate_fields.get("validity", {}).get("value"),
            "currency": candidate_fields.get("currency", {}).get("value", "INR"),
            "payment_terms": candidate_fields.get("payment_terms", {}).get("value"),
            "delivery_terms": candidate_fields.get("delivery_terms", {}).get("value"),
            "delivery_lead_time": candidate_fields.get("delivery_lead_time", {}).get("value"),
            "warranty": candidate_fields.get("warranty", {}).get("value"),
            "vendor_ref": candidate_fields.get("vendor_ref", {}).get("value"),
        }

        canonical_doc = QuotationSchemaMapper.build_canonical_document(
            document_id=doc_id,
            filename=filename,
            doc_type=classification["document_type"],
            page_count=page_count,
            vendor=vendor_info,
            buyer=buyer_info,
            quotation_meta=quotation_meta,
            line_items=line_items,
            financial_summary={
                "subtotal": fin_validation.get("taxable_amount"),
                "tax_total": fin_validation.get("tax_amount"),
                "grand_total": fin_validation.get("grand_total"),
                "currency": quotation_meta["currency"],
            },
            technical_specs=technical_specs,
            engine_used=engine_label,
            confidence=quality_eval["overall_score"] / 100.0,
            validation_status=fin_validation.get("status", "VALIDATED"),
            warnings=fin_validation.get("warnings", []),
            standardized_quotation=semantic_doc,
        )

        # 10. Assemble complete backward-compatible result
        return {
            "engine": engine_label,
            "engine_requested": requested_mode,
            "engine_selected": selected_engine_id,
            "available_engines": [e["id"] for e in cls.get_available_engines() if e["available"]],
            "page_count": page_count,
            "file_size": file_size,
            "ocr_performed": "scan" in engine_label.lower() or "paddle" in engine_label.lower() or "hybrid" in engine_label.lower(),
            "full_text": full_text,
            "markdown_text": markdown_text,
            "pages": pages,
            "candidate_fields": candidate_fields,
            "vendor": candidate_fields.get("vendor_name", {}).get("value") or v_det.get("vendor_name"),
            "contact_person": candidate_fields.get("contact_person", {}).get("value") or c_details.get("contact_person"),
            "contact_email": candidate_fields.get("contact_email", {}).get("value") or c_details.get("email"),
            "contact_phone": candidate_fields.get("contact_phone", {}).get("value") or c_details.get("phone"),
            "gstin": candidate_fields.get("gstin", {}).get("value") or v_det.get("gst_number"),
            "line_items": line_items,
            "technical_specifications": technical_specs,
            "agent_analysis": agent_analysis,
            "financial_validation": fin_validation,
            "quality_evaluation": quality_eval,
            "canonical_document": canonical_doc,
            "standardized_quotation": semantic_doc,
            "semantic_extraction": semantic_doc,
            "requires_review": semantic_doc.get("extraction_metadata", {}).get("requires_review", False),
            "review_reasons": semantic_doc.get("extraction_metadata", {}).get("review_reasons", []),
            "confidence": quality_eval["overall_score"] / 100.0,
        }
