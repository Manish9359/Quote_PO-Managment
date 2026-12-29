"""
PaddleOCR Engine with OpenCV Image Preprocessing.
Implements PP-OCRv4 pipeline:
1. PyMuPDF page rasterization to high-DPI images
2. OpenCV de-skewing via Canny + minAreaRect
3. Adaptive Gaussian thresholding & morphological closing
4. Bounding box clustering into lines
5. Clean artifact post-processing
"""
import os
import logging
from typing import Dict, Any, List, Optional, Tuple
import numpy as np
import cv2
from PIL import Image
import pymupdf as fitz

from app.services.ocr.text_processing import clean_text_artifacts, reposition_contact_block

logger = logging.getLogger("PaddleEngine")


class PaddleEngine:
    """PaddleOCR / PP-OCRv4 Engine with OpenCV preprocessing."""

    def __init__(self, lang: str = "en", use_gpu: bool = False):
        self.lang = lang
        self.use_gpu = use_gpu
        self._paddle_ocr = None
        self._rapid_ocr = None
        self._initialized = False

    def _init_model(self):
        if self._initialized:
            return

        # Attempt 1: Standard paddleocr
        try:
            from paddleocr import PaddleOCR
            self._paddle_ocr = PaddleOCR(lang=self.lang, use_gpu=self.use_gpu, show_log=False)
            logger.info("Initialized PaddleOCR engine successfully.")
            self._initialized = True
            return
        except Exception as e:
            logger.debug(f"paddleocr package not directly available: {e}")

        # Attempt 2: RapidOCR (PaddleOCR models ported to ONNX runtime)
        try:
            from rapidocr_onnxruntime import RapidOCR
            self._rapid_ocr = RapidOCR()
            logger.info("Initialized RapidOCR (ONNX PaddleOCR v4) engine successfully.")
            self._initialized = True
            return
        except Exception as e:
            try:
                from rapidocr import RapidOCR
                self._rapid_ocr = RapidOCR()
                logger.info("Initialized RapidOCR engine successfully.")
                self._initialized = True
                return
            except Exception as e2:
                logger.debug(f"rapidocr not available: {e2}")

        self._initialized = True

    def is_available(self) -> bool:
        self._init_model()
        return self._paddle_ocr is not None or self._rapid_ocr is not None

    def preprocess_image(self, img_np: np.ndarray) -> np.ndarray:
        """
        OpenCV image preprocessing pipeline:
        - Grayscale conversion
        - De-skewing via Canny edge detection and minimum area bounding box
        - Denoising & Adaptive Gaussian thresholding
        - Morphological closing to bridge character gaps
        """
        try:
            if len(img_np.shape) == 3:
                gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
            else:
                gray = img_np.copy()

            # 1. De-skew
            edges = cv2.Canny(gray, 50, 150)
            coords = np.column_stack(np.where(edges > 0))
            angle = 0.0
            if coords.size > 0:
                rect = cv2.minAreaRect(coords)
                angle = rect[-1]
                if angle < -45:
                    angle = -(90 + angle)
                else:
                    angle = -angle

            (h, w) = gray.shape[:2]
            if abs(angle) > 0.5 and abs(angle) < 45:
                M = cv2.getRotationMatrix2D((w // 2, h // 2), angle, 1.0)
                gray = cv2.warpAffine(gray, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

            # 2. Denoising & Adaptive Thresholding
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            gray = clahe.apply(gray)
            denoised = cv2.fastNlMeansDenoising(gray, h=7)
            th = cv2.adaptiveThreshold(denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 15)

            # 3. Morphological closing to solidify text strokes
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 1))
            closed = cv2.morphologyEx(th, cv2.MORPH_CLOSE, kernel, iterations=1)

            return closed
        except Exception as e:
            logger.warning(f"Error during OpenCV preprocessing: {e}")
            return img_np

    def merge_boxes_into_lines(self, items: List[Any]) -> Tuple[str, float]:
        """
        Cluster OCR detection polygons into reading order lines and compute average confidence.
        Items can be:
        - PaddleOCR format: [ [poly, (text, score)], ... ]
        - RapidOCR format: [ [poly, text, score], ... ]
        """
        enriched = []
        heights = []
        total_score = 0.0
        score_count = 0

        for item in items:
            if not item:
                continue
            if len(item) == 2 and isinstance(item[1], (list, tuple)):
                # PaddleOCR: [poly, (txt, score)]
                poly, (txt, sc) = item
            elif len(item) >= 3:
                # RapidOCR: [poly, txt, sc]
                poly, txt, sc = item[0], item[1], float(item[2])
            else:
                continue

            if not txt or not str(txt).strip():
                continue

            try:
                xs = [pt[0] for pt in poly]
                ys = [pt[1] for pt in poly]
                x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
                cx = 0.5 * (x0 + x1)
                cy = 0.5 * (y0 + y1)
                h = max(1.0, y1 - y0)
                heights.append(h)
                sc_f = float(sc) if sc is not None else 0.85
                total_score += sc_f
                score_count += 1
                enriched.append({"text": str(txt).strip(), "score": sc_f, "x0": x0, "x1": x1, "cy": cy})
            except Exception:
                continue

        if not enriched:
            return "", 0.0

        avg_conf = total_score / score_count if score_count > 0 else 0.85
        y_tol = np.median(heights) * 0.6 if heights else 10.0

        # Group tokens into lines based on vertical tolerance
        lines: List[List[Dict[str, Any]]] = []
        for token in sorted(enriched, key=lambda t: t["cy"]):
            placed = False
            for line in lines:
                line_cy = np.mean([t["cy"] for t in line])
                if abs(token["cy"] - line_cy) <= y_tol:
                    line.append(token)
                    placed = True
                    break
            if not placed:
                lines.append([token])

        # Sort each line horizontally
        merged_lines = []
        for line in lines:
            sorted_line = sorted(line, key=lambda t: t["x0"])
            merged_lines.append(" ".join(t["text"] for t in sorted_line))

        return "\n".join(merged_lines), round(avg_conf, 3)

    def extract(self, pdf_path: str, dpi: int = 220) -> Dict[str, Any]:
        """
        Run PaddleOCR extraction across all pages of a PDF.
        """
        self._init_model()
        if not self.is_available():
            raise RuntimeError("Neither paddleocr nor rapidocr is installed or available.")

        doc = fitz.open(pdf_path)
        page_results = []
        full_text_list = []
        total_conf = 0.0
        conf_count = 0

        for idx, page in enumerate(doc):
            pno = idx + 1
            pix = page.get_pixmap(dpi=dpi, alpha=False)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            img_np = np.array(img)

            prepped = self.preprocess_image(img_np)
            page_text = ""
            page_conf = 0.88

            # Run Paddle or Rapid
            if self._paddle_ocr is not None:
                try:
                    res = self._paddle_ocr.ocr(prepped, cls=False)
                    if res and res[0]:
                        page_text, page_conf = self.merge_boxes_into_lines(res[0])
                except Exception as ocr_err:
                    logger.warning(f"PaddleOCR failed on page {pno}: {ocr_err}")
            elif self._rapid_ocr is not None:
                try:
                    res, _ = self._rapid_ocr(prepped)
                    if res:
                        page_text, page_conf = self.merge_boxes_into_lines(res)
                except Exception as ocr_err:
                    logger.warning(f"RapidOCR failed on page {pno}: {ocr_err}")

            page_text = clean_text_artifacts(page_text)
            full_text_list.append(page_text)
            total_conf += page_conf
            conf_count += 1

            page_results.append({
                "page_number": pno,
                "text": page_text,
                "confidence": page_conf,
                "word_count": len(page_text.split()),
            })

        doc.close()

        combined_text = "\n\n--- Page Break ---\n\n".join(full_text_list)
        combined_text = reposition_contact_block(combined_text)
        overall_conf = round(total_conf / conf_count, 3) if conf_count > 0 else 0.88

        return {
            "engine": "PaddleOCR",
            "page_count": len(page_results),
            "full_text": combined_text,
            "markdown_text": combined_text,
            "pages": page_results,
            "confidence": overall_conf,
        }
