"""
Text & Data Normalizer for QIN Intelligent Extraction.
Normalizes OCR artifacts, broken line hyphenations, non-breaking spaces,
unicode currency characters, and detached decimals.
"""
import re
from typing import Optional, Union, Any
from decimal import Decimal


class TextNormalizer:
    """Cleans raw text streams and converts string numbers safely."""

    @classmethod
    def clean_text(cls, text: str) -> str:
        """Strip non-printable characters and normalize spacing and quotes."""
        if not text:
            return ""
        s = text
        # Normalize non-breaking and unusual spaces
        s = s.replace("\u00a0", " ").replace("\u200b", "").replace("\u202f", " ")
        # Normalize smart quotes and dashes
        s = s.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
        s = s.replace("\u2013", "-").replace("\u2014", "-")
        # Fix detached hyphenations
        s = re.sub(r"(\w+)-\s*\n\s*(\w+)", r"\1\2", s)
        # Collapse excessive whitespace
        s = re.sub(r"[ \t]+", " ", s)
        return s.strip()

    @classmethod
    def parse_float(cls, val_str: Any, default: float = 0.0) -> float:
        """Safely parse float from string representation with commas and currency signs."""
        if val_str is None:
            return default
        if isinstance(val_str, (int, float)):
            return float(val_str)
        s = str(val_str).strip()
        cleaned = re.sub(r"[^\d.]", "", s.replace(",", ""))
        try:
            return float(cleaned) if cleaned else default
        except Exception:
            return default

    @classmethod
    def parse_int(cls, val_str: Any, default: int = 1) -> int:
        """Safely parse integer from string."""
        if val_str is None:
            return default
        if isinstance(val_str, int):
            return val_str
        if isinstance(val_str, float):
            return int(val_str)
        m = re.search(r"\b(\d{1,8})\b", str(val_str).replace(",", ""))
        if m:
            return int(m.group(1))
        return default
