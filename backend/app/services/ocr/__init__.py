"""
Multi-Engine OCR Package for Quotation & Document Intelligence.
Integrates PyMuPDF, IBM Docling, PaddleOCR, and OpenCV Hybrid Engine.
"""
from app.services.ocr.multi_engine_service import MultiEngineOcrService
from app.services.ocr.pymupdf_engine import PyMuPdfEngine
from app.services.ocr.paddle_engine import PaddleEngine
from app.services.ocr.docling_engine import DoclingEngine
from app.services.ocr.hybrid_engine import HybridEngine
from app.services.ocr.text_processing import clean_text_artifacts, reposition_contact_block

__all__ = [
    "MultiEngineOcrService",
    "PyMuPdfEngine",
    "PaddleEngine",
    "DoclingEngine",
    "HybridEngine",
    "clean_text_artifacts",
    "reposition_contact_block",
]
