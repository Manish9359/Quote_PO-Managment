"""
Layout Analyzer for QIN Intelligent Document Understanding.
Analyzes page geometry, multi-column layouts, header/body/footer zones,
and whitespace profiling.
"""
from typing import Dict, Any, List, Tuple


class LayoutAnalyzer:
    """Analyzes physical layout geometry of PDF pages."""

    @classmethod
    def analyze_page_layout(cls, blocks: List[Dict[str, Any]], page_width: float = 612.0, page_height: float = 792.0) -> Dict[str, Any]:
        """
        Segment page into Header, Body, and Footer zones, and detect column count.
        """
        header_limit = page_height * 0.18
        footer_limit = page_height * 0.85

        header_blocks = []
        body_blocks = []
        footer_blocks = []

        x_coords = []

        for b in blocks:
            bbox = b.get("bbox", [0, 0, 0, 0])
            if len(bbox) < 4:
                continue
            y_mid = (bbox[1] + bbox[3]) / 2.0
            x_mid = (bbox[0] + bbox[2]) / 2.0
            x_coords.append(x_mid)

            if y_mid < header_limit:
                header_blocks.append(b)
            elif y_mid > footer_limit:
                footer_blocks.append(b)
            else:
                body_blocks.append(b)

        # Multi-column detection by x-coordinate clustering
        is_multi_column = False
        num_columns = 1
        if len(x_coords) > 10:
            left_count = sum(1 for x in x_coords if x < page_width * 0.45)
            right_count = sum(1 for x in x_coords if x > page_width * 0.55)
            if left_count > 4 and right_count > 4:
                is_multi_column = True
                num_columns = 2

        return {
            "page_dimensions": {"width": page_width, "height": page_height},
            "header_zone": {"blocks_count": len(header_blocks), "y_max": header_limit},
            "footer_zone": {"blocks_count": len(footer_blocks), "y_min": footer_limit},
            "body_zone": {"blocks_count": len(body_blocks)},
            "is_multi_column": is_multi_column,
            "estimated_columns": num_columns,
        }
