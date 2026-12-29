"""
Pytest configuration and test fixtures for QIN backend.
"""
import os
import sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest
from typing import Generator
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.main import app
from app.api.dependencies import get_db
from app.models.user import User
from app.core.security import hash_password
from app.core.permissions import get_default_permissions_for_role

# In-memory SQLite database for isolated test runs
TEST_DATABASE_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function")
def db_session() -> Generator[Session, None, None]:
    """Create fresh tables for every test function and drop afterwards."""
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    try:
        # Seed test admin and user
        admin_user = User(
            username="testadmin",
            email="admin@test.local",
            name="Test Administrator",
            designation="System Admin",
            role="Admin",
            hashed_password=hash_password("AdminPass123!"),
            is_active=True,
            is_superuser=True,
            permissions=get_default_permissions_for_role("Admin"),
        )
        std_user = User(
            username="testuser",
            email="user@test.local",
            name="Standard Test User",
            designation="Engineer",
            role="Standard User",
            hashed_password=hash_password("UserPass123!"),
            is_active=True,
            is_superuser=False,
            permissions=get_default_permissions_for_role("Standard User"),
        )
        session.add(admin_user)
        session.add(std_user)
        session.commit()

        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(scope="function")
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Test client with overridden get_db dependency."""
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def admin_token(client: TestClient) -> str:
    """Authenticate as testadmin and return session token."""
    res = client.post("/api/v1/auth/login", json={"username": "testadmin", "password": "AdminPass123!"})
    assert res.status_code == 200
    return res.json()["token"]


@pytest.fixture
def user_token(client: TestClient) -> str:
    """Authenticate as testuser and return session token."""
    res = client.post("/api/v1/auth/login", json={"username": "testuser", "password": "UserPass123!"})
    assert res.status_code == 200
    return res.json()["token"]
