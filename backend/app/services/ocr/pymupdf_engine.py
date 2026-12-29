"""
PyMuPDF (fitz) OCR and Native Layout Extraction Engine.
Extracts high-fidelity native text, page blocks, tables, fonts, and bounding boxes.
Provides the fastest and highest precision extraction for digital PDFs.
"""
import os
import logging
from typing import Dict, Any, List, Optional
import pymupdf as fitz

from app.services.ocr.text_processing import clean_text_artifacts, reposition_contact_block

logger = logging.getLogger("PyMuPdfEngine")


class PyMuPdfEngine:
    """Native PDF stream and layout engine using PyMuPDF."""

    def __init__(self):
        pass

    def extract(self, pdf_path: str) -> Dict[str, Any]:
        """
        Extract native digital text and blocks from PDF.
        Returns:
            - full_text: cleaned string text of all pages
            - markdown_text: formatted pseudo-markdown
            - pages: list of per-page text, word count, blocks
            - page_count: total pages
            - tables: extracted tabular structures (if any)
            - confidence: estimated extraction confidence
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        doc = fitz.open(pdf_path)
        page_results = []
        full_text_parts = []
        markdown_parts = []
        all_tables = []
        total_words = 0

        for idx, page in enumerate(doc):
            pno = idx + 1
            # 1. Native text stream
            page_text = page.get_text("text").strip()
            page_text = clean_text_artifacts(page_text)

            # 2. Extract structured blocks
            blocks = page.get_text("blocks")
            clean_blocks = []
            for b in blocks:
                # b: (x0, y0, x1, y1, text, block_no, block_type)
                if len(b) >= 5 and b[4].strip():
                    clean_blocks.append({
                        "bbox": [round(b[0], 2), round(b[1], 2), round(b[2], 2), round(b[3], 2)],
                        "text": b[4].strip(),
                    })

            # 3. Detect and extract tables if PyMuPDF table finder is supported
            tables_on_page = []
            try:
                tabs = page.find_tables()
                for t in tabs:
                    table_rows = t.extract()
                    if table_rows:
                        tables_on_page.append(table_rows)
                        all_tables.append({
                            "page": pno,
                            "rows": table_rows,
                        })
            except Exception as tab_err:
                logger.debug(f"PyMuPDF table detection note on page {pno}: {tab_err}")

            words = len(page_text.split())
            total_words += words

            page_results.append({
                "page_number": pno,
                "text": page_text,
                "word_count": words,
                "blocks": clean_blocks,
                "has_tables": len(tables_on_page) > 0,
            })

            full_text_parts.append(page_text)

            # Build markdown-styled page
            md_page = f"## Page {pno}\n\n{page_text}"
            if tables_on_page:
                md_page += "\n\n### Extracted Tables\n"
                for tr in tables_on_page:
                    if len(tr) > 1:
                        header = "| " + " | ".join(str(c or "").replace("\n", " ").strip() for c in tr[0]) + " |"
                        separator = "| " + " | ".join("---" for _ in tr[0]) + " |"
                        rows = ["| " + " | ".join(str(c or "").replace("\n", " ").strip() for c in r) + " |" for r in tr[1:]]
                        md_page += "\n" + "\n".join([header, separator] + rows) + "\n"
            markdown_parts.append(md_page)

        doc.close()

        combined_text = "\n\n--- Page Break ---\n\n".join(full_text_parts)
        combined_text = reposition_contact_block(combined_text)

        # Confidence heuristic: if high word count on native text, confidence is very high (0.95+)
        confidence = 0.96 if total_words > 50 else (0.75 if total_words > 10 else 0.40)

        return {
            "engine": "PyMuPDF",
            "page_count": len(page_results),
            "full_text": combined_text,
            "markdown_text": "\n\n".join(markdown_parts),
            "pages": page_results,
            "tables": all_tables,
            "word_count": total_words,
            "confidence": confidence,
            "is_digital": total_words > 20,
        }
