"""
PyMuPDF (fitz) Native PDF & Vector Layout Engine.
Extracts high-fidelity native text, spatial coordinates, block geometry,
fonts, and vector table boundaries for digital PDFs.
"""
import os
import re
import logging
from typing import Dict, Any, List, Optional
import pymupdf as fitz

from app.services.pdf_extraction.engines.base import BaseEngine

logger = logging.getLogger("PyMuPdfEngine")


class PyMuPdfEngine(BaseEngine):
    """High-speed native PDF extractor using PyMuPDF."""

    engine_id: str = "pymupdf"
    name: str = "PyMuPDF Native Engine"
    description: str = "Instant native text, font metadata, and vector table extraction for digital PDFs"
    capabilities: List[str] = ["native_text", "bounding_boxes", "vector_tables", "fonts", "metadata"]

    def __init__(self, use_gpu: bool = False):
        super().__init__(use_gpu=use_gpu)

    def is_available(self) -> bool:
        return True

    def extract(self, pdf_path: str, **kwargs) -> Dict[str, Any]:
        """
        Extract digital text, blocks, and tables from PDF using PyMuPDF.
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        doc = fitz.open(pdf_path)
        page_results = []
        full_text_parts = []
        markdown_parts = []
        all_tables = []
        total_words = 0
        total_images = 0

        all_doc_emails: List[str] = []
        all_doc_links: List[Dict[str, Any]] = []

        for idx, page in enumerate(doc):
            pno = idx + 1
            # 1. Native text stream
            page_text = page.get_text("text").strip()

            # 2. Extract structured blocks with bounding boxes
            blocks = page.get_text("blocks")
            clean_blocks = []
            for b in blocks:
                # b: (x0, y0, x1, y1, text, block_no, block_type)
                if len(b) >= 5 and str(b[4]).strip():
                    clean_blocks.append({
                        "bbox": [round(b[0], 2), round(b[1], 2), round(b[2], 2), round(b[3], 2)],
                        "text": str(b[4]).strip(),
                        "type": "text" if len(b) > 6 and b[6] == 0 else "image",
                    })

            # Check image count on page
            images = page.get_images()
            total_images += len(images)

            # 2.5 Extract hyperlinks & annotations (especially mailto: or email links)
            page_links: List[Dict[str, Any]] = []
            link_emails: List[str] = []
            try:
                for link in page.get_links():
                    uri = str(link.get("uri") or "").strip()
                    if uri:
                        r = link.get("from")
                        bbox = [round(r.x0, 2), round(r.y0, 2), round(r.x1, 2), round(r.y1, 2)] if r else [0, 0, 0, 0]
                        clean_link = {
                            "kind": link.get("kind"),
                            "uri": uri,
                            "xref": link.get("xref"),
                            "bbox": bbox,
                        }
                        page_links.append(clean_link)
                        all_doc_links.append(clean_link)
                        if uri.lower().startswith("mailto:") or "@" in uri:
                            raw_email = re.sub(r"^mailto:", "", uri, flags=re.I).split("?")[0].strip()
                            m_em = re.search(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})", raw_email)
                            if m_em:
                                clean_em = m_em.group(1).strip()
                                if clean_em not in link_emails:
                                    link_emails.append(clean_em)
                                if clean_em not in all_doc_emails:
                                    all_doc_emails.append(clean_em)
                                clean_blocks.append({
                                    "bbox": bbox,
                                    "text": f"Contact Email: {clean_em}",
                                    "type": "link_email",
                                })
                for annot in page.annots():
                    info = annot.info or {}
                    content = str(info.get("content") or "") + " " + str(info.get("subject") or "")
                    for m_em in re.finditer(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})", content):
                        em = m_em.group(1).strip()
                        if em not in link_emails:
                            link_emails.append(em)
                        if em not in all_doc_emails:
                            all_doc_emails.append(em)
            except Exception as link_err:
                logger.debug(f"PyMuPDF link extraction note on page {pno}: {link_err}")

            if link_emails:
                for em in link_emails:
                    if em.lower() not in page_text.lower():
                        page_text += f"\nContact Email: {em}"

            # 3. Detect and extract tables using PyMuPDF table finder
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
                            "bbox": list(t.bbox) if hasattr(t, "bbox") else [],
                        })
            except Exception as tab_err:
                logger.debug(f"PyMuPDF table detection note on page {pno}: {tab_err}")

            words = len(page_text.split())
            total_words += words
            is_scanned_page = (words < 15 and len(images) > 0)

            page_results.append({
                "page_number": pno,
                "text": page_text,
                "word_count": words,
                "image_count": len(images),
                "blocks": clean_blocks,
                "links": page_links,
                "link_emails": link_emails,
                "has_tables": len(tables_on_page) > 0,
                "is_scanned": is_scanned_page,
                "confidence": 0.99 if not is_scanned_page else 0.40,
            })

            full_text_parts.append(page_text)

            # Build markdown formatted view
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

        page_count = len(doc)
        doc.close()

        is_digital = total_words >= (15 * max(1, page_count))
        confidence = 0.98 if is_digital else 0.45

        return {
            "engine": "PyMuPDF",
            "engine_id": self.engine_id,
            "page_count": page_count,
            "full_text": "\n\n--- Page Break ---\n\n".join(full_text_parts),
            "markdown_text": "\n\n".join(markdown_parts),
            "pages": page_results,
            "tables": all_tables,
            "word_count": total_words,
            "is_digital": is_digital,
            "confidence": confidence,
            "document_emails": all_doc_emails,
            "document_links": all_doc_links,
            "metadata": {
                "total_images": total_images,
                "average_words_per_page": round(total_words / max(1, page_count), 1),
                "document_emails": all_doc_emails,
            },
        }

    def _extract_tables(self, pdf_path: str) -> List[Dict[str, Any]]:
        """Direct helper to extract tables across all pages."""
        res = self.extract(pdf_path)
        return res.get("tables", [])
