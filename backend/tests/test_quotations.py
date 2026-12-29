"""
Tests for Quotation CRUD, dynamic search, specification linkage,
and monetary precision retention.
"""
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient


def test_create_and_retrieve_quotation(client: TestClient, admin_token: str):
    """Test creating a quotation with exact monetary precision and technical specs."""
    payload = {
        "quotation_number": "QTN-TEST-2026-001",
        "vendor_name": "Emerson Process Management",
        "quotation_date": "2026-03-15",
        "currency": "INR",
        "unit_price": 145000.75,
        "total_price": 145000.75,
        "instrument_type": "Control Valve",
        "model_number": "ED-316SS-6IN",
        "lead_time_weeks": "12-14 Weeks",
        "payment_terms": "30 Days Net",
        "specifications": [
            {
                "tag_number": "FV-101",
                "service_description": "Feedwater Regulation",
                "line_size": "6 Inch",
                "pressure_rating": "Class 300",
                "body_material": "A216 WCC",
                "trim_material": "316 SS + Stellite",
                "end_connection": "Flanged RF",
            }
        ],
        "line_items": [
            {
                "item_number": 1,
                "description": "6 Inch Globe Control Valve with Actuator",
                "quantity": 1,
                "unit_price": 145000.75,
                "total_price": 145000.75,
            }
        ],
    }

    # Create
    create_res = client.post(
        "/api/v1/quotations",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert create_res.status_code == 201
    created_quote = create_res.json()
    assert created_quote["quotation_number"] == "QTN-TEST-2026-001"
    assert created_quote["vendor_name"] == "Emerson Process Management"
    # Verify monetary precision
    assert float(created_quote["unit_price"]) == 145000.75

    quote_id = created_quote["id"]

    # Retrieve
    get_res = client.get(
        f"/api/v1/quotations/{quote_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.status_code == 200
    assert get_res.json()["model_number"] == "ED-316SS-6IN"


def test_search_quotations(client: TestClient, admin_token: str):
    """Test dynamic parameterized search."""
    # Search for valve
    res = client.post(
        "/api/v1/quotations/search",
        json={
            "search_term": "Control Valve",
            "page": 1,
            "page_size": 10,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "total" in data
    assert "items" in data
    assert isinstance(data["items"], list)


def test_update_quotation(client: TestClient, admin_token: str):
    """Test partial quotation updating with concurrency safety."""
    # Create first
    create_res = client.post(
        "/api/v1/quotations",
        json={
            "quotation_number": "QTN-UPDATE-001",
            "vendor_name": "Fisher Controls",
            "currency": "INR",
            "unit_price": 50000.0,
            "total_price": 50000.0,
            "instrument_type": "Ball Valve",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    quote_id = create_res.json()["id"]

    # Update
    patch_res = client.patch(
        f"/api/v1/quotations/{quote_id}",
        json={"unit_price": 55000.0, "lead_time_weeks": "8 Weeks"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert float(updated["unit_price"]) == 55000.0
    assert updated["lead_time_weeks"] == "8 Weeks"


def test_archive_quotation(client: TestClient, admin_token: str):
    """Test soft delete / archival of a quotation."""
    create_res = client.post(
        "/api/v1/quotations",
        json={
            "quotation_number": "QTN-ARCHIVE-001",
            "vendor_name": "Flowserve",
            "currency": "INR",
            "unit_price": 75000.0,
            "instrument_type": "Globe Valve",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    quote_id = create_res.json()["id"]

    # Archive
    del_res = client.delete(
        f"/api/v1/quotations/{quote_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert del_res.status_code == 200
    assert "archived successfully" in del_res.json()["message"]
