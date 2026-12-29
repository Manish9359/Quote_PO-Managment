"""
Quality Evaluation for QIN Intelligent PDF Extraction.
Wraps the multi-dimensional confidence and quality scoring system.
"""
from typing import Dict, Any, List
from app.services.pdf_extraction.validation.confidence_manager import ConfidenceManager


class QualityEvaluator:
    """Evaluates multi-dimensional extraction quality."""

    @classmethod
    def evaluate(
        cls,
        text_data: Dict[str, Any],
        table_data: Dict[str, Any],
        financial_data: Dict[str, Any],
        technical_data: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Generate four separate quality scores and aggregate report."""
        return ConfidenceManager.evaluate_quality(
            text_data=text_data,
            table_data=table_data,
            financial_data=financial_data,
            technical_data=technical_data,
        )
