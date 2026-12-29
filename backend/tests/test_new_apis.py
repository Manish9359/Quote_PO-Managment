"""
API integration & security tests for Product AI Brief, DB-agnostic SQL Backup/Restore,
and normalized dict-based RBAC permissions.
"""
from fastapi.testclient import TestClient


def test_product_ai_brief_requires_auth(client: TestClient):
    """Unauthenticated request to product AI brief must return 401."""
    res = client.post(
        "/api/quotations/product-ai-brief",
        json={"record": {"Make": "Endress+Hauser", "Instrument Type": "Pressure Transmitter"}},
    )
    assert res.status_code == 401


def test_product_ai_brief_generates_structured_summary(client: TestClient, user_token: str):
    """Authenticated user receives a complete single-product AI brief and benchmark."""
    res = client.post(
        "/api/quotations/product-ai-brief",
        headers={"Authorization": f"Bearer {user_token}"},
        json={
            "record": {
                "Make": "Endress+Hauser",
                "Instrument Type": "Pressure Transmitter",
                "Model": "PMP71",
                "Qty": 2,
                "Price INR": 80000,
                "Total Price": 160000,
                "Quote Ref": "Q-TEST-001",
                "Protocol": "4-20mA HART",
            }
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert isinstance(data["summary"], str) and len(data["summary"]) > 10
    assert isinstance(data["technical_highlights"], list) and len(data["technical_highlights"]) >= 3
    assert isinstance(data["procurement_recommendations"], list) and len(data["procurement_recommendations"]) >= 1
    assert "commercial_benchmark" in data


def test_backup_export_and_restore_rbac(client: TestClient, user_token: str):
    """Standard user must be blocked (403) from DB backup export and restore."""
    res_export = client.post(
        "/api/data/backup-export",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_export.status_code == 403

    res_restore = client.post(
        "/api/data/restore",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_restore.status_code == 403


def test_backup_export_and_restore_roundtrip(client: TestClient, admin_token: str):
    """Admin can export a DB-agnostic SQL backup and restore it via uploaded payload."""
    res_export = client.post(
        "/api/data/backup-export",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_export.status_code == 200
    export_data = res_export.json()
    assert export_data["ok"] is True
    backup = export_data["backup"]
    assert backup["format"] == "qin-sql-backup"
    assert isinstance(backup["tables"], dict)
    assert "users" in backup["tables"]

    res_restore = client.post(
        "/api/data/restore",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"backup": backup, "filename": "test-roundtrip.json"},
    )
    assert res_restore.status_code == 200
    restore_data = res_restore.json()
    assert restore_data["ok"] is True
    assert restore_data["restoredBackup"] == "test-roundtrip.json"


def test_normalized_permissions_returned_on_users_and_me(client: TestClient, admin_token: str, user_token: str):
    """GET /api/me and GET /api/users return canonical { canView..canImport, modules } dicts."""
    me_res = client.get("/api/me", headers={"Authorization": f"Bearer {user_token}"})
    assert me_res.status_code == 200
    me_perms = me_res.json()["user"]["permissions"]
    assert isinstance(me_perms, dict)
    assert "canView" in me_perms
    assert isinstance(me_perms.get("modules"), dict)
    assert len(me_perms["modules"]) == 8

    users_res = client.get("/api/users", headers={"Authorization": f"Bearer {admin_token}"})
    assert users_res.status_code == 200
    for u in users_res.json()["users"]:
        assert isinstance(u["permissions"], dict)
        assert isinstance(u["permissions"].get("modules"), dict)
        assert len(u["permissions"]["modules"]) == 8
