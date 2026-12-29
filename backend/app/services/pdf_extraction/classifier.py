"""
High-Level Classifier for QIN Intelligent PDF Extraction.
Wraps document and page-level classification logic.
"""
from typing import Dict, Any, List
from app.services.pdf_extraction.document_understanding.document_classifier import DocumentClassifier


class DocumentPageClassifier:
    """Classifies documents and their constituent pages."""

    @classmethod
    def classify(cls, full_text: str, filename: str, pages: List[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Classify document metadata and per-page layout modes."""
        p1 = pages[0].get("text", "") if pages else ""
        doc_info = DocumentClassifier.classify_document(full_text, filename, p1)

        page_modes = []
        if pages:
            for p in pages:
                mode = DocumentClassifier.classify_page(p)
                page_modes.append({
                    "page_number": p.get("page_number", 1),
                    "mode": mode,
                })

        return {
            "document_info": doc_info,
            "page_modes": page_modes,
        }
