"""
Tests for backward-compatible legacy API endpoints (/api/data, /api/analysis, etc.)
ensuring complete compatibility with existing React frontend interfaces.
"""
import pytest
from fastapi.testclient import TestClient


def test_legacy_data_endpoint(client: TestClient):
    """Verify /api/data returns valid rows and analysisCount."""
    response = client.get("/api/data")
    assert response.status_code == 200
    data = response.json()
    assert "rows" in data
    assert "analysisCount" in data
    assert isinstance(data["rows"], list)


def test_legacy_analysis_endpoint(client: TestClient):
    """Verify /api/analysis returns engineering analysis rows."""
    response = client.get("/api/analysis")
    assert response.status_code == 200
    data = response.json()
    assert "rows" in data
    assert "count" in data
    assert isinstance(data["rows"], list)


def test_legacy_settings_endpoint(client: TestClient):
    """Verify /api/settings returns configuration object."""
    response = client.get("/api/settings")
    assert response.status_code == 200
    data = response.json()
    assert "companyName" in data
    assert "currency" in data


def test_legacy_saved_searches(client: TestClient):
    """Verify /api/saved-searches returns searches list."""
    response = client.get("/api/saved-searches")
    assert response.status_code == 200
    data = response.json()
    assert "searches" in data


def test_legacy_login_and_me_flow(client: TestClient):
    """Verify /api/login and /api/me authentication flow."""
    # 1. Login with username and password
    login_resp = client.post(
        "/api/login",
        json={"username": "testadmin", "password": "AdminPass123!"},
    )
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert "token" in login_data
    assert "user" in login_data
    assert login_data["user"]["role"] in ("admin", "Admin")

    token = login_data["token"]

    # 2. Call /api/me with Bearer token
    me_resp = client.get(
        "/api/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_resp.status_code == 200
    me_data = me_resp.json()
    assert me_data["user"] is not None
    assert me_data["user"]["username"] == "testadmin"

    # 3. Call /api/project-context
    ctx_resp = client.post(
        "/api/project-context",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "projectName": "Refinery Modernization Unit 4",
            "projectLocation": "Mumbai",
            "contactPerson": "Lead Engineer",
        },
    )
    assert ctx_resp.status_code == 200
    assert ctx_resp.json()["ok"] is True

    # 4. Call /api/activity
    act_resp = client.post(
        "/api/activity",
        headers={"Authorization": f"Bearer {token}"},
        json={"action": "QUOTATION_SEARCH", "detail": "Searched Pressure Transmitters"},
    )
    assert act_resp.status_code == 200
    assert act_resp.json()["ok"] is True

    # 5. Call /api/logout
    logout_resp = client.post(
        "/api/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_resp.status_code == 200
    assert logout_resp.json()["ok"] is True
