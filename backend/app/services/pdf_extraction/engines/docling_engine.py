"""
IBM Docling Document Extraction Engine.
Extracts rich structured text, markdown, multi-column reading order,
and deep tabular structures with cell matching for complex engineering documents.
"""
import os
import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional

from app.services.pdf_extraction.engines.base import BaseEngine

logger = logging.getLogger("DoclingEngine")


def clean_nans(obj: Any) -> Any:
    """Recursively convert float NaN/Infinity to None for clean JSON serialization."""
    import math
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    elif isinstance(obj, dict):
        return {k: clean_nans(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [clean_nans(elem) for elem in obj]
    return obj


class DoclingEngine(BaseEngine):
    """IBM Docling Document Converter Engine."""

    engine_id: str = "docling"
    name: str = "IBM Docling Layout Engine"
    description: str = "Deep document layout analysis, table structure, reading order, and clean markdown export"
    capabilities: List[str] = ["complex_layout", "table_structure", "cell_matching", "markdown", "reading_order"]

    def __init__(self, use_gpu: bool = False):
        super().__init__(use_gpu=use_gpu)
        self._converter = None
        self._initialized = False

    def _init_converter(self):
        if self._initialized:
            return

        try:
            from docling.datamodel.base_models import InputFormat
            from docling.datamodel.pipeline_options import PdfPipelineOptions
            from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
            from docling.document_converter import DocumentConverter, PdfFormatOption

            pipeline_options = PdfPipelineOptions()
            pipeline_options.do_ocr = True
            pipeline_options.do_table_structure = True
            pipeline_options.table_structure_options.do_cell_matching = True
            pipeline_options.ocr_options.lang = ["en"]

            dev = AcceleratorDevice.CPU
            if self.use_gpu:
                try:
                    dev = AcceleratorDevice.GPU
                    logger.info("Using GPU for Docling OCR accelerator.")
                except Exception:
                    dev = AcceleratorDevice.CPU

            pipeline_options.accelerator_options = AcceleratorOptions(num_threads=4, device=dev)

            self._converter = DocumentConverter(
                format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options)}
            )
            self._initialized = True
            logger.info("Docling DocumentConverter initialized successfully.")
        except Exception as e:
            logger.debug(f"Docling not available: {e}")
            self._initialized = True

    def is_available(self) -> bool:
        self._init_converter()
        return self._converter is not None

    def extract(self, pdf_path: str, **kwargs) -> Dict[str, Any]:
        """Execute deep layout and table parsing using IBM Docling."""
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        self._init_converter()
        if self._converter is None:
            raise RuntimeError("IBM Docling is not initialized or not installed in environment.")

        conv_result = self._converter.convert(Path(pdf_path))
        doc_obj = conv_result.document

        markdown_text = doc_obj.export_to_markdown()

        extracted_tables = []
        try:
            for tbl in doc_obj.tables:
                df = tbl.export_to_dataframe(doc=doc_obj)
                if not df.empty:
                    df_cleaned = df.where(df.notnull(), None)
                    raw_rows = df_cleaned.values.tolist()
                    header_row = [str(col).strip() for col in df.columns]
                    all_rows = [header_row] + raw_rows
                    clean_rows = clean_nans(all_rows)

                    pno = 1
                    if hasattr(tbl, "prov") and tbl.prov and len(tbl.prov) > 0:
                        pno = getattr(tbl.prov[0], "page_no", 1)

                    extracted_tables.append({
                        "page": pno,
                        "rows": clean_rows,
                        "num_rows": len(clean_rows),
                        "num_cols": len(header_row),
                    })
        except Exception as e:
            logger.warning(f"Error parsing tables from Docling document: {e}")

        # Extract hyperlinks & emails from PDF links if present
        all_doc_emails = []
        try:
            import pymupdf as fitz
            import re
            with fitz.open(pdf_path) as check_d:
                for p in check_d:
                    for l in p.get_links():
                        uri = str(l.get("uri") or "").strip()
                        if uri.lower().startswith("mailto:") or "@" in uri:
                            raw_email = re.sub(r"^mailto:", "", uri, flags=re.I).split("?")[0].strip()
                            m_em = re.search(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,10})", raw_email)
                            if m_em:
                                clean_em = m_em.group(1).strip()
                                if clean_em not in all_doc_emails:
                                    all_doc_emails.append(clean_em)
        except Exception as link_ex:
            logger.debug(f"Docling PDF link check note: {link_ex}")

        # Page-level representation
        pages = []
        page_texts = markdown_text.split("<!-- page break -->")
        if len(page_texts) <= 1:
            page_texts = markdown_text.split("\n## Page ")
            if len(page_texts) > 1:
                page_texts = [f"## Page {pt}" if i > 0 else pt for i, pt in enumerate(page_texts)]

        if not page_texts or (len(page_texts) == 1 and not page_texts[0].strip()):
            page_texts = [markdown_text]

        for p_idx, pt in enumerate(page_texts):
            clean_pt = pt.strip()
            if p_idx == 0 and all_doc_emails:
                for em in all_doc_emails:
                    if em.lower() not in clean_pt.lower():
                        clean_pt += f"\nContact Email: {em}"
            pages.append({
                "page_number": p_idx + 1,
                "text": clean_pt,
                "word_count": len(clean_pt.split()),
                "has_tables": any(t["page"] == (p_idx + 1) for t in extracted_tables),
                "confidence": 0.96,
                "link_emails": all_doc_emails if p_idx == 0 else [],
            })

        return {
            "engine": "IBM Docling",
            "engine_id": self.engine_id,
            "page_count": len(pages),
            "full_text": markdown_text,
            "markdown_text": markdown_text,
            "pages": pages,
            "tables": extracted_tables,
            "is_digital": True,
            "confidence": 0.96,
            "document_emails": all_doc_emails,
            "metadata": {
                "num_tables": len(extracted_tables),
                "document_emails": all_doc_emails,
            },
        }
