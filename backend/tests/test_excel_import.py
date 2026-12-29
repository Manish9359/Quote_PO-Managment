"""
Automated test suite for Excel & CSV Direct Data Import.
Tests template generation, column mapping heuristics, previewing, and database ingestion.
"""
import io
import pytest
from decimal import Decimal
from fastapi.testclient import TestClient
from app.services.excel_import_service import ExcelImportService


def test_template_generation_and_preview():
    """Verify standard template generates valid openpyxl workbook and previews 4 records."""
    buf = ExcelImportService.generate_import_template()
    content = buf.getvalue()
    assert len(content) > 2000

    preview = ExcelImportService.preview_excel(content, "quotation_import_template.xlsx")
    assert preview["ok"] is True
    assert preview["total_rows"] == 4
    assert preview["unique_vendors_count"] >= 3
    assert len(preview["sample_records"]) == 4

    first = preview["sample_records"][0]
    assert first["Quote Ref"] == "QTN-EMR-2026-081"
    assert first["Vendor / Make"] == "Emerson Process Management"
    assert first["Unit Price INR"] == 48500.0
    assert first["Qty"] == 2
    assert first["Total Price INR"] == 97000.0


def test_csv_import_parsing():
    """Verify CSV data stream parses correctly with currency signs, commas, and dates."""
    csv_text = """Quote Ref,Make,Date,Instrument Type,Model,Qty,Unit Price,Total Price,Remarks
QTN-TEST-001,ABB Limited,14.11.2026,Pressure Transmitter,266MST,2,"Rs. 45,000.00","90,000",Standard Range
QTN-TEST-002,Honeywell,2026-11-10,Smart Valve Positioner,APX100,1,"$ 850.50",850.50,HART comms
"""
    records = ExcelImportService.parse_excel_or_csv(csv_text.encode("utf-8"), "test.csv")
    assert len(records) == 2
    assert records[0]["quote_ref"] == "QTN-TEST-001"
    assert records[0]["vendor"] == "ABB Limited"
    assert records[0]["quantity"] == 2
    assert records[0]["unit_price"] == Decimal("45000.00")
    assert records[0]["total_price"] == Decimal("90000")
    assert records[0]["quote_date"] == "14.11.2026"

    assert records[1]["quote_ref"] == "QTN-TEST-002"
    assert records[1]["vendor"] == "Honeywell"
    assert records[1]["unit_price"] == Decimal("850.50")
    assert records[1]["quote_date"] == "10.11.2026"


def test_api_template_and_preview_endpoints(client: TestClient, admin_token: str):
    """Verify HTTP API endpoints for template download and preview."""
    # 1. Download template
    t_resp = client.get("/api/v1/quotations/import-template")
    assert t_resp.status_code == 200
    assert "spreadsheetml" in t_resp.headers.get("content-type", "")

    # 2. Preview endpoint
    files = {"file": ("test_import.xlsx", t_resp.content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    p_resp = client.post("/api/v1/quotations/preview-excel", files=files)
    assert p_resp.status_code == 200
    p_data = p_resp.json()
    assert p_data["ok"] is True
    assert p_data["total_rows"] == 4


def test_api_import_excel_execution(client: TestClient, admin_token: str):
    """Verify HTTP API endpoint for executing an Excel import."""
    t_resp = client.get("/api/v1/quotations/import-template")
    assert t_resp.status_code == 200

    files = {"file": ("direct_upload.xlsx", t_resp.content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    data = {"mode": "append"}
    headers = {"Authorization": f"Bearer {admin_token}"}

    i_resp = client.post(
        "/api/v1/quotations/import-excel",
        files=files,
        data=data,
        headers=headers,
    )
    assert i_resp.status_code == 200
    res = i_resp.json()
    assert res["ok"] is True
    assert res["imported_count"] >= 1
    assert res["total_line_items"] == 4


def test_legacy_data_import_endpoints(client: TestClient, admin_token: str):
    """Verify legacy /api/data/import JSON and Excel endpoints work seamlessly."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Test JSON import matching quotationsApi.importData
    json_payload = {
        "rows": [
            {
                "Quote Ref": "QTN-LEGACY-001",
                "Make": "Fisher Controls",
                "Model": "ED-667",
                "Instrument Type": "Control Valve",
                "Price INR": 125000,
                "Qty": 1,
            }
        ]
    }
    j_resp = client.post("/api/data/import", json=json_payload, headers=headers)
    assert j_resp.status_code == 200
    assert j_resp.json()["ok"] is True
    assert j_resp.json()["count"] >= 1

    # 2. Test legacy Excel template download
    t_resp = client.get("/api/data/import-template")
    assert t_resp.status_code == 200
    assert len(t_resp.content) > 1000
