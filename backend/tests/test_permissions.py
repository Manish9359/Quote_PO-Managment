"""
Tests for Role-Based Access Control (RBAC) and permission enforcement.
"""
import pytest
from fastapi.testclient import TestClient


def test_standard_user_blocked_from_admin_users(client: TestClient, user_token: str):
    """Standard user should receive 403 Forbidden when accessing user administration."""
    res = client.get(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res.status_code == 403
    assert "Permission denied" in res.json()["detail"]


def test_admin_user_permitted_on_admin_users(client: TestClient, admin_token: str):
    """Admin user should be permitted to list users."""
    res = client.get(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    users = res.json()
    assert isinstance(users, list)
    assert len(users) >= 2


def test_standard_user_blocked_from_custom_fields(client: TestClient, user_token: str):
    """Standard user without CUSTOM_FIELDS_MANAGE receives 403."""
    res = client.get(
        "/api/v1/admin/custom-fields",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res.status_code == 403


def test_admin_can_access_custom_fields(client: TestClient, admin_token: str):
    """Admin can view and manage custom fields."""
    res = client.get(
        "/api/v1/admin/custom-fields",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
