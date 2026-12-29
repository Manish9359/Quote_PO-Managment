"""
Intelligent Engine Router for QIN Extraction Platform.
Routes document extraction dynamically to the optimal engine based on:
- User selected mode (auto, pymupdf, docling, paddle, hybrid)
- Document digital text density
- Presence of complex tables or multi-column layout
- Image/scan presence
"""
import logging
from typing import Dict, Any, List

from app.core.config import settings

logger = logging.getLogger("EngineRouter")


class EngineRouter:
    """Routes PDF extraction to the most capable and efficient engine."""

    @classmethod
    def select_engine(
        cls,
        requested_mode: str,
        doc_analysis: Dict[str, Any],
        available_engines: Dict[str, bool],
    ) -> str:
        """
        Determine which engine should process the document.
        """
        req = (requested_mode or "auto").lower().strip()

        # Engine aliases
        if req in ("ibm_docling", "docling_ocr", "docling-project", "docling"):
            req = "docling"
        elif req in ("paddleocr", "paddle_ocr"):
            req = "paddle"
        elif req in ("fitz", "pymupdf_native"):
            req = "pymupdf"

        # If user explicitly requested a specific valid engine, use it
        if req in ("pymupdf", "docling", "paddle", "hybrid", "tesseract"):
            if available_engines.get(req, False):
                return req
            logger.warning(f"Requested engine '{req}' is not available, falling back to auto consensus.")

        # AUTO CONSENSUS ROUTER
        is_predominantly_digital = doc_analysis.get("is_predominantly_digital", True)
        total_images = doc_analysis.get("total_images", 0)
        page_count = doc_analysis.get("page_count", 1)
        has_complex_tables = doc_analysis.get("has_complex_tables", False) or doc_analysis.get("tables_count", 0) > 2

        # 1. Scanned Document: low text density and high image count
        if not is_predominantly_digital:
            if available_engines.get("paddle"):
                return "paddle"
            elif available_engines.get("hybrid"):
                return "hybrid"
            elif available_engines.get("tesseract"):
                return "tesseract"
            return "pymupdf"

        # 2. Digital Document with deep tabular layouts:
        # If document has complex multi-page tables and Docling is available, use Docling for deep layout precision
        if has_complex_tables and available_engines.get("docling"):
            logger.info("Routing digital document with complex tables to Docling engine.")
            return "docling"

        # 3. Default high-speed digital vector extraction
        return "pymupdf"
