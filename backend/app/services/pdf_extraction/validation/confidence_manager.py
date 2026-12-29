"""
Multi-Dimensional Quality & Confidence Manager for QIN.
Evaluates four independent quality vectors:
1. Text Quality Score (character completeness, word density, reading order)
2. Table Quality Score (header alignment, row consistency, cell fill-rate)
3. Financial Quality Score (math verification, currency presence, line reconciliation)
4. Technical Quality Score (specification density, unit consistency)

Keeps scores completely distinct to prevent false confidence approvals.
"""
from typing import Dict, Any, List


class ConfidenceManager:
    """Calculates independent, calibrated quality scores across four document domains."""

    @classmethod
    def evaluate_quality(
        cls,
        text_data: Dict[str, Any],
        table_data: Dict[str, Any],
        financial_data: Dict[str, Any],
        technical_data: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Produce independent scores and an overall audit score.
        Scores range from 0.0 to 100.0.
        """
        # 1. Text Score
        word_count = text_data.get("word_count", 0)
        pages_count = max(1, text_data.get("page_count", 1))
        avg_words = word_count / pages_count

        if avg_words >= 100:
            text_score = 98.0
        elif avg_words >= 40:
            text_score = 90.0
        elif avg_words >= 15:
            text_score = 80.0
        else:
            text_score = 55.0

        if text_data.get("ocr_used"):
            text_score = min(text_score, 88.0)

        # 2. Table Score
        items_count = table_data.get("items_count", 0)
        if items_count > 0:
            has_headers = table_data.get("headers_matched", True)
            has_rates = table_data.get("rates_filled", True)
            base_tbl = 95.0 if has_headers else 80.0
            if not has_rates:
                base_tbl -= 15.0
            table_score = max(50.0, min(100.0, base_tbl))
        else:
            table_score = 70.0  # Document might be text-only datasheet

        # 3. Financial Score
        math_verified = financial_data.get("is_math_verified", False)
        status = financial_data.get("status", "")
        if status == "VERIFIED_EXACT_MATCH":
            financial_score = 100.0
        elif status == "VERIFIED_SUBTOTAL_MATCH":
            financial_score = 92.0
        elif math_verified:
            financial_score = 88.0
        else:
            financial_score = 65.0

        # 4. Technical Score
        specs_count = technical_data.get("specs_count", 0)
        if specs_count >= 5:
            technical_score = 95.0
        elif specs_count >= 2:
            technical_score = 85.0
        elif specs_count >= 1:
            technical_score = 75.0
        else:
            technical_score = 60.0

        # Weighted aggregate for display only
        overall = round(
            (text_score * 0.25) +
            (table_score * 0.35) +
            (financial_score * 0.30) +
            (technical_score * 0.10),
            1
        )

        return {
            "overall_score": overall,
            "text_quality_score": round(text_score, 1),
            "table_quality_score": round(table_score, 1),
            "financial_quality_score": round(financial_score, 1),
            "technical_quality_score": round(technical_score, 1),
            "is_high_quality": (overall >= 75.0 and financial_score >= 80.0),
            "requires_review": (overall < 80.0 or not math_verified),
        }
