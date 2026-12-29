"""
Hybrid Engine: PyMuPDF Rasterization + OpenCV Image Enhancement + Vision OCR.
Optimized for low-contrast scans, watermarked documents, photocopies, and noisy invoices.
Applies:
1. PyMuPDF high-DPI rasterization (220-300 DPI)
2. OpenCV CLAHE contrast enhancement
3. Adaptive Gaussian thresholding & fast non-local means denoising
4. Sharpening convolution filter
5. Vision OCR via PaddleOCR / RapidOCR or Tesseract
"""
import os
import logging
from typing import Dict, Any, List, Optional
import numpy as np
import cv2
from PIL import Image
import pymupdf as fitz

from app.services.pdf_extraction.engines.base import BaseEngine

logger = logging.getLogger("HybridEngine")


class HybridEngine(BaseEngine):
    """Hybrid PyMuPDF + OpenCV Image Enhancement + Vision OCR Engine."""

    engine_id: str = "hybrid"
    name: str = "Hybrid Engine (PyMuPDF + OpenCV CLAHE + Vision)"
    description: str = "Adaptive histogram equalization, denoising, and sharpening for low-contrast scans and noisy documents"
    capabilities: List[str] = ["image_enhancement", "clahe", "denoise", "sharpen", "ocr_scanned"]

    def __init__(self, use_gpu: bool = False):
        super().__init__(use_gpu=use_gpu)

    def is_available(self) -> bool:
        return True

    def enhance_page_image(self, pix: fitz.Pixmap) -> Image.Image:
        """Apply OpenCV CLAHE, adaptive thresholding, denoising, and sharpening."""
        img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        img_np = np.array(img)

        try:
            gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
            # CLAHE contrast enhancement
            clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
            gray = clahe.apply(gray)
            # Adaptive thresholding
            thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 35, 15)
            # Denoising
            denoised = cv2.fastNlMeansDenoising(thresh, h=10)
            # 3x3 sharpening kernel
            kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
            sharpened = cv2.filter2D(denoised, -1, kernel)
            final_img = cv2.cvtColor(sharpened, cv2.COLOR_GRAY2RGB)
            return Image.fromarray(final_img)
        except Exception as e:
            logger.warning(f"OpenCV enhancement error, using raw image: {e}")
            return img

    def extract(self, pdf_path: str, dpi: int = 220, **kwargs) -> Dict[str, Any]:
        """Render pages, enhance with OpenCV pipeline, and run Vision OCR."""
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        from app.services.pdf_extraction.engines.paddleocr_engine import PaddleOcrEngine
        from app.services.pdf_extraction.engines.tesseract_engine import TesseractEngine

        paddle_eng = PaddleOcrEngine(use_gpu=self.use_gpu)
        paddle_available = paddle_eng.is_available()

        tesseract_eng = TesseractEngine()
        tesseract_available = tesseract_eng.is_available()

        doc = fitz.open(pdf_path)
        page_results = []
        full_text_list = []
        total_conf = 0.0
        total_words = 0

        for idx, page in enumerate(doc):
            pno = idx + 1
            pix = page.get_pixmap(dpi=dpi, alpha=False)
            enhanced_img = self.enhance_page_image(pix)
            enhanced_np = np.array(enhanced_img)

            page_text = ""
            conf = 0.90

            # Priority 1: PaddleOCR / RapidOCR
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

            # Priority 2: Tesseract OCR
            if not page_text and tesseract_available:
                try:
                    import pytesseract
                    page_text = pytesseract.image_to_string(enhanced_img, config="--psm 6").strip()
                    conf = 0.88
                except Exception as t_err:
                    logger.warning(f"Tesseract fallback error on page {pno}: {t_err}")

            # Priority 3: PyMuPDF native page text
            if not page_text:
                page_text = page.get_text("text").strip()
                conf = 0.80

            words = len(page_text.split())
            total_words += words
            total_conf += conf

            page_results.append({
                "page_number": pno,
                "text": page_text,
                "confidence": conf,
                "word_count": words,
                "is_scanned": True,
            })
            full_text_list.append(page_text)

        page_count = len(doc)
        doc.close()

        avg_confidence = round(total_conf / max(1, page_count), 4)

        return {
            "engine": "Hybrid (PyMuPDF + OpenCV CLAHE + Vision)",
            "engine_id": self.engine_id,
            "page_count": page_count,
            "full_text": "\n\n--- Page Break ---\n\n".join(full_text_list),
            "markdown_text": "\n\n".join([f"## Page {i+1}\n\n{t}" for i, t in enumerate(full_text_list)]),
            "pages": page_results,
            "tables": [],
            "word_count": total_words,
            "is_digital": False,
            "confidence": avg_confidence,
            "metadata": {
                "dpi": dpi,
                "clahe_applied": True,
                "denoised": True,
            },
        }
