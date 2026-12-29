"""
Document & Page Pre-Extraction Analyzer for QIN.
Inspects physical composition before heavy OCR invocation:
- Vector text density
- Raster image ratio
- Embedded table outlines
- Scanned page vs native digital classification
"""
import os
from typing import Dict, Any, List
import pymupdf as fitz


class DocumentAnalyzer:
    """Fast pre-extraction document and page inspector."""

    @classmethod
    def analyze_pdf(cls, pdf_path: str) -> Dict[str, Any]:
        """
        Scan all pages of a PDF and assess digital text density and image coverage.
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        doc = fitz.open(pdf_path)
        page_count = len(doc)
        page_analyses = []
        total_words = 0
        total_images = 0
        digital_pages = 0
        scanned_pages = 0

        for idx, page in enumerate(doc):
            pno = idx + 1
            text = page.get_text("text").strip()
            words = len(text.split())
            images = page.get_images()
            num_images = len(images)

            total_words += words
            total_images += num_images

            # Classification
            if words >= 15:
                classification = "DIGITAL"
                digital_pages += 1
            elif num_images > 0:
                classification = "SCANNED"
                scanned_pages += 1
            else:
                classification = "EMPTY_OR_UNKNOWN"

            page_analyses.append({
                "page_number": pno,
                "word_count": words,
                "image_count": num_images,
                "classification": classification,
            })

        doc.close()

        is_predominantly_digital = (digital_pages >= scanned_pages) and (total_words >= 30)

        return {
            "page_count": page_count,
            "total_words": total_words,
            "total_images": total_images,
            "digital_pages": digital_pages,
            "scanned_pages": scanned_pages,
            "is_predominantly_digital": is_predominantly_digital,
            "pages": page_analyses,
        }
