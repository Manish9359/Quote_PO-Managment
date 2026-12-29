"""
Unit and integration tests for authentication and session management.
"""
import pytest
from fastapi.testclient import TestClient
from app.core.security import hash_password, verify_password


def test_login_success(client: TestClient):
    """Test login with valid credentials returns 200, user payload, and session cookie."""
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "testadmin", "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "token" in data
    assert data["user"]["username"] == "testadmin"
    assert data["user"]["role"] == "Admin"
    assert "qin_session" in res.cookies


def test_login_invalid_password(client: TestClient):
    """Test login with wrong password returns 401."""
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "testadmin", "password": "WrongPassword!"},
    )
    assert res.status_code == 401
    assert "Invalid username or password" in res.json()["detail"]


def test_login_nonexistent_user(client: TestClient):
    """Test login with non-existent user returns 401 with generic error message."""
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "unknown_user", "password": "SomePassword123"},
    )
    assert res.status_code == 401
    assert "Invalid username or password" in res.json()["detail"]


def test_get_current_user_profile(client: TestClient, admin_token: str):
    """Test fetching /auth/me with Bearer token."""
    res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    user_info = res.json()
    assert user_info["username"] == "testadmin"
    assert user_info["is_superuser"] is True
    assert len(user_info["permissions"]) > 0


def test_get_current_user_unauthorized(client: TestClient):
    """Test fetching /auth/me without credentials returns 401."""
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401


def test_logout(client: TestClient, admin_token: str):
    """Test logout invalidates the session and deletes cookie."""
    # Logout
    res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200

    # Ensure token is now rejected
    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert me_res.status_code == 401


def test_password_hashing_security():
    """Verify password hashing produces distinct salts and validates correctly."""
    pw = "SuperSecretPassword123!"
    h1 = hash_password(pw)
    h2 = hash_password(pw)
    assert h1 != h2  # Unique salt per hash
    assert verify_password(pw, h1) is True
    assert verify_password("WrongPassword", h1) is False
