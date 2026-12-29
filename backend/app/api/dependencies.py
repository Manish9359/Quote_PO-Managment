"""
FastAPI dependency injection utilities for database sessions,
authentication context, and RBAC permission enforcement.
"""
from typing import Generator, Optional, Callable
from fastapi import Depends, Request, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.user import User, UserSession
from app.services.auth_service import AuthService
from app.core.exceptions import UnauthorizedError, ForbiddenError


def get_db() -> Generator[Session, None, None]:
    """Provide a transactional database session scope."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    """
    Extract current authenticated user from either session cookie or Bearer header.
    Validates expiration and user active state.
    """
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    if not token:
        token = request.cookies.get("qin_session") or request.cookies.get("sid")

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = AuthService.get_user_from_session(db, token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def get_current_user_optional(
    request: Request,
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Extract current authenticated user if present, otherwise return None."""
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    if not token:
        token = request.cookies.get("qin_session") or request.cookies.get("sid")
    if not token:
        return None
    try:
        return AuthService.get_user_from_session(db, token)
    except Exception:
        return None


def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Verify that authenticated user is active."""
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated.",
        )
    return current_user


def require_permission(permission: str) -> Callable:
    """
    Dependency factory to check if the user has a specific permission or superuser status.
    """
    from app.core.permissions import has_app_permission

    def permission_checker(
        current_user: User = Depends(get_current_active_user),
    ) -> User:
        if not has_app_permission(
            current_user.permissions,
            permission,
            role=str(current_user.role or "user"),
            is_superuser=bool(current_user.is_superuser),
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied: Missing '{permission}' authority.",
            )
        return current_user

    return permission_checker
