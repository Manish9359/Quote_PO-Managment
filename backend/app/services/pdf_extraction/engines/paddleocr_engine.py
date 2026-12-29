"""
PaddleOCR / RapidOCR Vision Engine with OpenCV Preprocessing.
Executes PP-OCRv4 vision pipelines for scanned PDFs, noisy prints,
and image-embedded documents with line clustering and confidence metrics.
"""
import os
import logging
from typing import Dict, Any, List, Optional, Tuple
import numpy as np
import cv2
from PIL import Image
import pymupdf as fitz

from app.services.pdf_extraction.engines.base import BaseEngine

logger = logging.getLogger("PaddleOcrEngine")


class PaddleOcrEngine(BaseEngine):
    """PaddleOCR / RapidOCR (PP-OCRv4) Vision Engine."""

    engine_id: str = "paddle"
    name: str = "PaddleOCR (PP-OCRv4 Vision)"
    description: str = "Vision OCR with OpenCV de-skewing and CLAHE for scanned documents and complex image layouts"
    capabilities: List[str] = ["ocr_scanned", "de_skew", "bounding_boxes", "confidence_per_word"]

    def __init__(self, lang: str = "en", use_gpu: bool = False):
        super().__init__(use_gpu=use_gpu)
        self.lang = lang
        self._paddle_ocr = None
        self._rapid_ocr = None
        self._initialized = False

    def _init_model(self):
        if self._initialized:
            return

        # Attempt 1: Standard paddleocr package
        try:
            from paddleocr import PaddleOCR
            self._paddle_ocr = PaddleOCR(lang=self.lang, use_gpu=self.use_gpu, show_log=False)
            logger.info("Initialized PaddleOCR engine successfully.")
            self._initialized = True
            return
        except Exception as e:
            logger.debug(f"paddleocr package not directly available: {e}")

        # Attempt 2: RapidOCR ONNX runtime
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
        """Apply OpenCV de-skewing, adaptive contrast enhancement, and noise filtering."""
        try:
            if len(img_np.shape) == 3:
                gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
            else:
                gray = img_np.copy()

            # Deskewing check via minimum area rectangle on text contours
            coords = np.column_stack(np.where(gray < 240))
            if len(coords) > 50:
                angle = cv2.minAreaRect(coords)[-1]
                if angle < -45:
                    angle = -(90 + angle)
                elif angle > 45:
                    angle = 90 - angle
                else:
                    angle = -angle

                if abs(angle) > 0.5 and abs(angle) < 45.0:
                    (h, w) = gray.shape[:2]
                    center = (w // 2, h // 2)
                    M = cv2.getRotationMatrix2D(center, angle, 1.0)
                    gray = cv2.warpAffine(gray, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

            # CLAHE contrast enhancement
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            enhanced = clahe.apply(gray)
            return cv2.cvtColor(enhanced, cv2.COLOR_GRAY2RGB)
        except Exception as ex:
            logger.debug(f"OpenCV preprocessing fallback to original image: {ex}")
            return img_np

    def merge_boxes_into_lines(self, ocr_results: List[Any]) -> Tuple[str, float]:
        """Group detected text boxes into readable horizontal lines."""
        if not ocr_results:
            return "", 0.0

        items = []
        conf_sum = 0.0
        count = 0

        for r in ocr_results:
            try:
                # RapidOCR format: [box, text, score]
                # PaddleOCR format: [box, (text, score)]
                box = r[0]
                if isinstance(r[1], (tuple, list)):
                    txt = str(r[1][0]).strip()
                    score = float(r[1][1])
                else:
                    txt = str(r[1]).strip()
                    score = float(r[2]) if len(r) > 2 else 0.85

                if not txt:
                    continue

                pts = np.array(box)
                y_top = float(np.min(pts[:, 1]))
                x_left = float(np.min(pts[:, 0]))

                items.append({
                    "text": txt,
                    "y": y_top,
                    "x": x_left,
                    "score": score,
                    "bbox": [round(float(pts[0][0]), 1), round(float(pts[0][1]), 1), round(float(pts[2][0]), 1), round(float(pts[2][1]), 1)] if len(pts) >= 4 else [],
                })
                conf_sum += score
                count += 1
            except Exception as e:
                logger.debug(f"Error parsing OCR line element: {e}")

        if not items:
            return "", 0.0

        # Sort top-to-bottom then left-to-right
        items.sort(key=lambda it: it["y"])
        lines: List[List[Dict[str, Any]]] = []
        cur_line: List[Dict[str, Any]] = []
        cur_y = items[0]["y"]

        for it in items:
            if abs(it["y"] - cur_y) < 14:
                cur_line.append(it)
            else:
                cur_line.sort(key=lambda x: x["x"])
                lines.append(cur_line)
                cur_line = [it]
                cur_y = it["y"]

        if cur_line:
            cur_line.sort(key=lambda x: x["x"])
            lines.append(cur_line)

        line_texts = [" ".join(token["text"] for token in l) for l in lines]
        full_text = "\n".join(line_texts)
        avg_conf = round(conf_sum / max(1, count), 4)
        return full_text, avg_conf

    def extract(self, pdf_path: str, dpi: int = 220, **kwargs) -> Dict[str, Any]:
        """Rasterize pages, enhance with OpenCV, and execute Vision OCR."""
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF not found: {pdf_path}")

        self._init_model()
        doc = fitz.open(pdf_path)
        page_results = []
        full_text_list = []
        total_conf = 0.0
        total_words = 0

        for idx, page in enumerate(doc):
            pno = idx + 1
            pix = page.get_pixmap(dpi=dpi, alpha=False)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            img_np = np.array(img)
            proc_np = self.preprocess_image(img_np)

            page_text = ""
            conf = 0.90
            ocr_boxes = []

            try:
                if self._paddle_ocr is not None:
                    res = self._paddle_ocr.ocr(proc_np, cls=False)
                    if res and res[0]:
                        page_text, conf = self.merge_boxes_into_lines(res[0])
                        ocr_boxes = res[0]
                elif self._rapid_ocr is not None:
                    res, _ = self._rapid_ocr(proc_np)
                    if res:
                        page_text, conf = self.merge_boxes_into_lines(res)
                        ocr_boxes = res
            except Exception as ocr_err:
                logger.warning(f"PaddleOCR failed on page {pno}: {ocr_err}")
                page_text = page.get_text("text").strip()
                conf = 0.50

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
            "engine": "PaddleOCR (PP-OCRv4 Vision)",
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
                "ocr_model": "PP-OCRv4 (RapidOCR / Paddle)",
            },
        }
