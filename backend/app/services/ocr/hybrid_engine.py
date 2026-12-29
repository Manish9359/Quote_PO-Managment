"""
Hybrid Multi-Engine OCR: PyMuPDF + OpenCV Image Enhancement + Vision OCR.
Processes low-contrast scans, watermarked documents, or messy invoices:
1. PyMuPDF renders pages at 220 DPI.
2. OpenCV applies CLAHE, adaptive gaussian thresholding, fast non-local means denoising, and sharpening.
3. Passes enhanced imagery to Docling / PaddleOCR / RapidOCR / Tesseract.
"""
import os
import logging
from typing import Dict, Any, List, Optional
import numpy as np
import cv2
from PIL import Image
import pymupdf as fitz

from app.services.ocr.text_processing import clean_text_artifacts, reposition_contact_block

logger = logging.getLogger("HybridEngine")


class HybridEngine:
    """PyMuPDF rasterization + OpenCV contrast enhancement + Vision OCR."""

    def __init__(self, use_gpu: bool = False):
        self.use_gpu = use_gpu

    def enhance_page_image(self, pix: fitz.Pixmap) -> Image.Image:
        """Apply OpenCV CLAHE, adaptive thresholding, denoising and sharpening."""
        img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        img_np = np.array(img)

        try:
            gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            gray = clahe.apply(gray)
            thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 35, 15)
            denoised = cv2.fastNlMeansDenoising(thresh, h=10)

            # Sharpening convolution kernel
            kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
            sharpened = cv2.filter2D(denoised, -1, kernel)
            final_img = cv2.cvtColor(sharpened, cv2.COLOR_GRAY2RGB)
            return Image.fromarray(final_img)
        except Exception as e:
            logger.warning(f"OpenCV enhancement error, using raw image: {e}")
            return img

    def extract(self, pdf_path: str, dpi: int = 220) -> Dict[str, Any]:
        """
        Render pages, apply OpenCV enhancement, and run vision OCR.
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        doc = fitz.open(pdf_path)
        page_results = []
        full_text_list = []

        # Check available vision backends in priority order:
        # 1. PaddleEngine
        # 2. Tesseract
        from app.services.ocr.paddle_engine import PaddleEngine
        paddle_eng = PaddleEngine(use_gpu=self.use_gpu)
        paddle_available = paddle_eng.is_available()

        tesseract_available = False
        try:
            import pytesseract
            tesseract_available = True
        except ImportError:
            pass

        for idx, page in enumerate(doc):
            pno = idx + 1
            pix = page.get_pixmap(dpi=dpi, alpha=False)
            enhanced_img = self.enhance_page_image(pix)
            enhanced_np = np.array(enhanced_img)

            page_text = ""
            conf = 0.90

            if paddle_available:
                try:
                    if paddle_eng._paddle_ocr is not None:
                        res = paddle_eng._paddle_ocr.ocr(enhanced_np, cls=False)
                        if res and res[0]:
                            page_text, conf = paddle_eng.merge_boxes_into_lines(res[0])
                    elif paddle_eng._rapid_ocr is not None:
                        res, _ = paddle_eng._rapid_ocr(enhanced_np)
                        if res:
                            page_text, conf = paddle_eng.merge_boxes_into_lines(res)
                except Exception as p_err:
                    logger.warning(f"Paddle hybrid error on page {pno}: {p_err}")

            if not page_text and tesseract_available:
                try:
                    import pytesseract
                    page_text = pytesseract.image_to_string(enhanced_img, config="--psm 6")
                    conf = 0.88
                except Exception as t_err:
                    logger.warning(f"Tesseract fallback error on page {pno}: {t_err}")

            if not page_text:
                # Fallback to PyMuPDF native page text
                page_text = page.get_text("text").strip()
                conf = 0.80

            page_text = clean_text_artifacts(page_text)
            full_text_list.append(page_text)

            page_results.append({
                "page_number": pno,
                "text": page_text,
                "confidence": conf,
                "word_count": len(page_text.split()),
            })

        doc.close()

        combined_text = "\n\n--- Page Break ---\n\n".join(full_text_list)
        combined_text = reposition_contact_block(combined_text)

        return {
            "engine": "Hybrid (PyMuPDF + OpenCV + Vision)",
            "page_count": len(page_results),
            "full_text": combined_text,
            "markdown_text": combined_text,
            "pages": page_results,
            "confidence": 0.93,
        }
