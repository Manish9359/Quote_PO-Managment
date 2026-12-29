"""
Tests for reports, CSV export with formula injection sanitization,
and multi-sheet Excel workbook generation.
"""
import pytest
from app.services.export_service import ExportService


def test_formula_injection_sanitization():
    """Verify cells starting with risky formula prefixes are safely sanitized."""
    assert ExportService.sanitize_cell("=1+1") == "'=1+1"
    assert ExportService.sanitize_cell("+cmd|' /C calc'!A0") == "'+cmd|' /C calc'!A0"
    assert ExportService.sanitize_cell("-2+3") == "'-2+3"
    assert ExportService.sanitize_cell("@SUM(1,2)") == "'@SUM(1,2)"
    # Safe text left untouched
    assert ExportService.sanitize_cell("Control Valve 6 Inch") == "Control Valve 6 Inch"
    assert ExportService.sanitize_cell(125000.50) == 125000.50


def test_export_endpoints(client, admin_token):
    """Test /api/v1/reports/export/excel and /api/v1/reports/export/csv endpoints."""
    # CSV export
    csv_res = client.get(
        "/api/v1/reports/export/csv",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["Content-Type"]

    # Excel export
    excel_res = client.get(
        "/api/v1/reports/export/excel",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert excel_res.status_code == 200
    assert "spreadsheetml" in excel_res.headers["Content-Type"]
    assert len(excel_res.content) > 1000  # Valid binary Excel file
