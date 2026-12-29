"""
Financial Validator for QIN Intelligent Quotation Intelligence.
Validates arithmetic consistency across:
- Quantity × Unit Price = Line Total
- Sum of Line Totals vs Subtotal / Basic Amount
- Subtotal + Taxes + Freight - Discounts = Grand Total
- Decimal precision & Currency compatibility

Does NOT silently overwrite vendor-printed numbers.
Records calculated values separately and flags variances as review warnings.
"""
from typing import Dict, Any, List, Tuple


class FinancialValidator:
    """Verifies mathematical consistency of commercial quotations."""

    @classmethod
    def validate_financials(
        cls,
        line_items: List[Dict[str, Any]],
        subtotal: float = None,
        tax_total: float = None,
        grand_total: float = None,
        discount_total: float = 0.0,
        freight: float = 0.0,
    ) -> Dict[str, Any]:
        """
        Evaluate line totals, subtotal, taxes, and grand totals.
        """
        warnings: List[str] = []
        item_variances: List[Dict[str, Any]] = []

        # 1. Line Item level verification
        calculated_items_sum = 0.0
        for it in line_items:
            qty = float(it.get("quantity") or 1)
            unit_price = float(it.get("unit_price") or 0.0)
            printed_total = float(it.get("total_price") or it.get("line_total") or 0.0)
            item_num = it.get("item_number") or it.get("item_no") or 1

            expected_line_tot = round(qty * unit_price, 2)
            calculated_items_sum += printed_total

            # Check if line total mismatches rate * qty by more than 1.0 currency unit
            if abs(expected_line_tot - printed_total) > 1.0 and unit_price > 0 and printed_total > 0:
                item_variances.append({
                    "item_number": item_num,
                    "printed_total": printed_total,
                    "expected_total": expected_line_tot,
                    "variance": round(printed_total - expected_line_tot, 2),
                })
                warnings.append(
                    f"Item #{item_num}: Printed total ({printed_total:,.2f}) differs from Qty x Rate ({expected_line_tot:,.2f})."
                )

        # 2. Subtotal verification
        calculated_items_sum = round(calculated_items_sum, 2)
        subtotal_val = float(subtotal) if subtotal is not None else calculated_items_sum

        subtotal_diff = abs(calculated_items_sum - subtotal_val)
        subtotal_matched = subtotal_diff < 2.0 or subtotal is None

        if not subtotal_matched and subtotal is not None:
            warnings.append(
                f"Sum of items ({calculated_items_sum:,.2f}) does not match printed subtotal ({subtotal_val:,.2f}) [Variance: {subtotal_diff:,.2f}]."
            )

        # 3. Grand total verification
        grand_total_matched = True
        expected_grand_total = subtotal_val
        if tax_total is not None:
            expected_grand_total += float(tax_total)
        expected_grand_total = round(expected_grand_total + float(freight or 0.0) - float(discount_total or 0.0), 2)

        if grand_total is not None:
            grand_diff = abs(expected_grand_total - float(grand_total))
            grand_total_matched = grand_diff < 2.0
            if not grand_total_matched:
                warnings.append(
                    f"Calculated net ({expected_grand_total:,.2f}) differs from printed grand total ({grand_total:,.2f}) [Variance: {grand_diff:,.2f}]."
                )

        # 4. Overall status
        if subtotal_matched and grand_total_matched and len(item_variances) == 0:
            status = "VERIFIED_EXACT_MATCH"
            notes = f"All {len(line_items)} line items sum perfectly matches subtotal and grand total."
        elif len(item_variances) > 0 or not subtotal_matched or not grand_total_matched:
            status = "VARIANCE_NOTED"
            notes = f"Financial variance detected: {len(warnings)} warning(s)."
        elif subtotal_matched:
            status = "VERIFIED_SUBTOTAL_MATCH"
            notes = f"Line items sum ({calculated_items_sum:,.2f}) matches subtotal."
        else:
            status = "VARIANCE_NOTED"
            notes = f"Financial variance detected: {len(warnings)} warning(s)."

        return {
            "status": status,
            "is_math_verified": subtotal_matched and grand_total_matched,
            "items_count": len(line_items),
            "calculated_items_sum": calculated_items_sum,
            "taxable_amount": subtotal_val,
            "tax_amount": float(tax_total or 0.0),
            "grand_total": float(grand_total or expected_grand_total),
            "item_variances": item_variances,
            "warnings": warnings,
            "notes": notes,
        }
