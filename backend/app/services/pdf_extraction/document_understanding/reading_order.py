"""
Reading Order Sorter for QIN Intelligent Document Understanding.
Orders text blocks and tokens according to natural reading hierarchy:
Supports single-column, two-column, and table-cell reading paths.
"""
from typing import Dict, Any, List


class ReadingOrderSorter:
    """Sorts spatial bounding blocks into top-down, left-to-right reading order."""

    @classmethod
    def sort_blocks(cls, blocks: List[Dict[str, Any]], is_multi_column: bool = False, column_boundary: float = 300.0) -> List[Dict[str, Any]]:
        """
        Sort blocks geometrically to reconstruct readable text flow.
        """
        if not blocks:
            return []

        if not is_multi_column:
            # Single-column: sort by y0 with 6pt line tolerance, then x0
            def key_single(b):
                bbox = b.get("bbox", [0, 0, 0, 0])
                return (round(bbox[1] / 6.0), bbox[0])
            return sorted(blocks, key=key_single)

        # Multi-column: separate into column bins
        col1 = []
        col2 = []
        full_width = []

        for b in blocks:
            bbox = b.get("bbox", [0, 0, 0, 0])
            if len(bbox) < 4:
                full_width.append(b)
                continue
            width = bbox[2] - bbox[0]
            if width > column_boundary * 1.4:
                full_width.append(b)
            elif bbox[0] < column_boundary:
                col1.append(b)
            else:
                col2.append(b)

        # Sort each partition
        def yx_key(b):
            bbox = b.get("bbox", [0, 0, 0, 0])
            return (round(bbox[1] / 6.0), bbox[0])

        col1_sorted = sorted(col1, key=yx_key)
        col2_sorted = sorted(col2, key=yx_key)
        full_sorted = sorted(full_width, key=yx_key)

        # Top headers (full width before columns)
        y_col_min = min([b.get("bbox", [0, 0, 0, 0])[1] for b in (col1 + col2)] or [999999])
        headers = [b for b in full_sorted if b.get("bbox", [0, 0, 0, 0])[1] < y_col_min]
        footers = [b for b in full_sorted if b.get("bbox", [0, 0, 0, 0])[1] >= y_col_min]

        return headers + col1_sorted + col2_sorted + footers
