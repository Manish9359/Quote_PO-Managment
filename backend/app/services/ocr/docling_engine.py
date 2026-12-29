"""
IBM Docling Document Extraction Engine.
Extracts rich structured text, markdown, multi-column reading order,
and detailed tabular structures with cell matching.
"""
import os
import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional

from app.services.ocr.text_processing import clean_text_artifacts, reposition_contact_block, clean_nans

logger = logging.getLogger("DoclingEngine")


class DoclingEngine:
    """IBM Docling Document Converter Engine."""

    def __init__(self, use_gpu: bool = False):
        self.use_gpu = use_gpu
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

    def extract(self, pdf_path: str) -> Dict[str, Any]:
        """Convert PDF to structured markdown, raw text, and tables using Docling."""
        self._init_converter()
        if not self.is_available():
            raise RuntimeError("docling is not installed or available.")

        pdf_file = Path(pdf_path)
        if not pdf_file.exists():
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        logger.info(f"Running Docling conversion on {pdf_file.name}")
        conv_res = self._converter.convert(pdf_file)

        # Markdown with preserved tables
        markdown_text = conv_res.document.export_to_markdown()
        markdown_text = clean_text_artifacts(markdown_text)
        markdown_text = reposition_contact_block(markdown_text)

        # Extract structured tables using Docling Document model
        doc_obj = conv_res.document
        extracted_tables = []
        if hasattr(doc_obj, "tables") and doc_obj.tables:
            for t_idx, tbl in enumerate(doc_obj.tables):
                try:
                    df = tbl.export_to_dataframe(doc=doc_obj)
                    if df is not None and not df.empty:
                        df_cleaned = df.where(df.notnull(), None)
                        header_row = [str(col).strip() for col in df.columns]
                        data_rows = df_cleaned.values.tolist()
                        all_rows = [header_row] + [[str(v).strip() if v is not None else "" for v in r] for r in data_rows]

                        page_num = 1
                        if hasattr(tbl, "prov") and tbl.prov and len(tbl.prov) > 0:
                            page_num = getattr(tbl.prov[0], "page_no", 1)

                        extracted_tables.append({
                            "table_index": t_idx,
                            "page": page_num,
                            "page_number": page_num,
                            "headers": header_row,
                            "rows": all_rows,
                            "num_rows": len(all_rows),
                            "num_cols": len(header_row),
                        })
                except Exception as ex:
                    logger.debug(f"Failed exporting Docling table {t_idx}: {ex}")

        # Extract per-page text
        pages = []
        num_pages = doc_obj.num_pages() if hasattr(doc_obj, "num_pages") else 1
        page_chunks = markdown_text.split("<!-- page break -->")
        if len(page_chunks) < num_pages:
            page_chunks = markdown_text.split("## Page ")

        for idx in range(num_pages):
            p_text = page_chunks[idx] if idx < len(page_chunks) else ""
            if not p_text.strip() and idx == 0:
                p_text = markdown_text
            p_text = clean_text_artifacts(p_text)
            pages.append({
                "page_number": idx + 1,
                "text": p_text,
                "word_count": len(p_text.split()),
                "has_tables": any(t["page"] == (idx + 1) for t in extracted_tables),
            })

        # Confidence extraction
        conf = 0.96
        if conv_res.confidence and hasattr(conv_res.confidence, "score"):
            conf = float(conv_res.confidence.score)

        return {
            "engine": "Docling",
            "page_count": num_pages,
            "full_text": markdown_text,
            "markdown_text": markdown_text,
            "pages": pages,
            "tables": extracted_tables,
            "confidence": conf,
            "status": getattr(conv_res.status, "name", str(conv_res.status)),
        }
