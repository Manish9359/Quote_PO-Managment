"""
Text processing and cleaning utilities for Multi-Engine OCR.
Cleans OCR artifacts, normalizes whitespace and encoding, repositions key headers,
and sanitizes floats for JSON serialization.
"""
import re
import math
import html
from typing import Any, Dict, List, Union


def clean_text_artifacts(text: str) -> str:
    """Clean OCR artifacts, remove stray glyph markers, and fix common formatting noise."""
    if not text:
        return ""

    # Remove Docling GLYPH artifacts e.g. GLYPH<...> or GLYPH&lt;...&gt;
    text = re.sub(r"GLYPH(?:<|&lt;).*?(?:>|&gt;)", "", text)

    # Decode standard HTML entities
    text = html.unescape(text)

    # Remove null bytes or control characters except tabs/newlines
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)

    # Fix common OCR split letters or quotes
    text = re.sub(r"([A-Za-z])\s+([’'])\s+([A-Za-z])", r"\1\2\3", text)

    # Normalize spacing and line breaks
    text = re.sub(r"[ \t]{2,}", " ", text)        # collapse multiple spaces
    text = re.sub(r" +\n", "\n", text)            # remove spaces before newline
    text = re.sub(r"\n{3,}", "\n\n", text)        # collapse >2 newlines to 2

    return text.strip()


def reposition_contact_block(text: str) -> str:
    """
    Detects main contact and vendor blocks (vendor name, GSTIN, phone, email, address)
    and ensures clean section hierarchy for entity extraction.
    """
    if not text:
        return ""

    text = text.replace("¦", "|")
    text = re.sub(r"[ \t]{2,}", " ", text)

    lines = [l.strip() for l in text.splitlines() if l.strip()]
    if not lines:
        return text

    contact_block: List[str] = []
    contact_keywords = re.compile(
        r"(gstin|gst\s*no|supplier\s*details|vendor|phone|tel|email|contact|pvt\s*ltd|private\s*limited|midc|road|street|nagar|\.com|@)",
        re.IGNORECASE,
    )

    found_at_bottom = False
    for i in range(len(lines) - 1, -1, -1):
        if contact_keywords.search(lines[i]):
            contact_block.insert(0, lines[i])
            found_at_bottom = True
        elif contact_block:
            break

    if found_at_bottom and contact_block:
        remaining_lines = lines[: len(lines) - len(contact_block)]
        rebuilt = contact_block + [""] + remaining_lines
        text = "\n".join(rebuilt)

    # Normalize markdown header spacing
    text = re.sub(r"(?<!\n)(##+\s*)", r"\n\1", text)
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


def clean_nans(obj: Any) -> Any:
    """Recursively clean NaN and Inf values for safe JSON serialization."""
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    elif isinstance(obj, dict):
        return {k: clean_nans(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [clean_nans(v) for v in obj]
    return obj
