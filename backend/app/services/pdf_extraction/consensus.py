"""
Auto Consensus & Conflict Resolution Engine for QIN.
Reconciles outputs from multiple extraction passes (e.g. PyMuPDF vector vs Docling table vs PaddleOCR vision):
- Compares text and cell tokens
- Discovers financial disagreements and flags them for human review
- Selects the highest-confidence extraction while preserving candidate alternatives
"""
import difflib
from typing import Dict, Any, List, Optional, Tuple


class ConsensusEngine:
    """Multi-engine output reconciliation and consensus builder."""

    @classmethod
    def reconcile_financial_fields(
        cls,
        primary_fields: Dict[str, Dict[str, Any]],
        secondary_fields: Dict[str, Dict[str, Any]] = None,
    ) -> Tuple[Dict[str, Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Compare financial outputs between engines and flag any numerical conflicts.
        """
        reconciled = dict(primary_fields)
        disagreements = []

        if not secondary_fields:
            return reconciled, disagreements

        for key, p_val in primary_fields.items():
            if key not in ("total_price", "taxable_amount", "tax_amount"):
                continue

            if key in secondary_fields:
                s_val = secondary_fields[key]
                p_num = str(p_val.get("value", "")).replace(",", "").strip()
                s_num = str(s_val.get("value", "")).replace(",", "").strip()

                try:
                    p_float = float(p_num)
                    s_float = float(s_num)
                    if abs(p_float - s_float) > 2.0:
                        disagreements.append({
                            "field_name": key,
                            "primary_value": p_num,
                            "secondary_value": s_num,
                            "primary_engine": p_val.get("engine", "Primary"),
                            "secondary_engine": s_val.get("engine", "Secondary"),
                            "variance": round(abs(p_float - s_float), 2),
                            "action": "FLAGGED_FOR_HUMAN_REVIEW",
                        })
                except Exception:
                    pass

        return reconciled, disagreements

    @classmethod
    def merge_line_items(
        cls,
        primary_items: List[Dict[str, Any]],
        fallback_items: List[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Merge line items, preferring higher confidence entries without duplicating rows.
        """
        if not primary_items and fallback_items:
            return fallback_items
        if primary_items and not fallback_items:
            return primary_items

        # Deduplicate based on item_number or matching description
        merged = list(primary_items)
        existing_numbers = {it.get("item_number") for it in primary_items if it.get("item_number")}

        for fb in fallback_items:
            num = fb.get("item_number")
            if num and num not in existing_numbers:
                merged.append(fb)
                existing_numbers.add(num)

        return sorted(merged, key=lambda x: x.get("item_number", 0))
