"""
User management API routes with RBAC permission enforcement.
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission, get_current_active_user
from app.models.user import User
from app.schemas.auth import UserResponse
from app.schemas.user import UserCreateRequest, UserUpdateRequest
from app.services.auth_service import AuthService
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/admin/users", tags=["User Management"])


@router.get("", response_model=List[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.USERS_VIEW)),
):
    """List all registered system users."""
    users = AuthService.list_users(db)
    return [
        UserResponse(
            id=u.id,
            username=u.username,
            email=u.email,
            full_name=u.full_name,
            role=u.role,
            is_active=u.is_active,
            is_superuser=u.is_superuser,
            permissions=u.permissions or [],
        )
        for u in users
    ]


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.USERS_MANAGE)),
):
    """Create a new user account with assigned role and permissions."""
    user = AuthService.create_user(
        db=db,
        username=payload.username,
        email=payload.email,
        password=payload.password,
        full_name=payload.full_name,
        role=payload.role,
        permissions=payload.permissions,
        is_superuser=payload.is_superuser,
    )

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="CREATE_USER",
        entity_type="USER",
        entity_id=user.id,
        details={"username": user.username, "role": user.role},
    )

    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        is_superuser=user.is_superuser,
        permissions=user.permissions or [],
    )


@router.patch("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: str,
    payload: UserUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.USERS_MANAGE)),
):
    """Update user role, permissions, password, or active status."""
    user = AuthService.update_user(
        db=db,
        user_id=user_id,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        role=payload.role,
        permissions=payload.permissions,
        is_active=payload.is_active,
    )

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPDATE_USER",
        entity_type="USER",
        entity_id=user.id,
        details={"updated_fields": payload.model_dump(exclude_unset=True, exclude={"password"})},
    )

    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        is_superuser=user.is_superuser,
        permissions=user.permissions or [],
    )


@router.delete("/{user_id}")
def deactivate_user(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.USERS_MANAGE)),
):
    """Deactivate user account (soft delete)."""
    if current_user.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot deactivate your own user account.",
        )

    user = AuthService.update_user(db=db, user_id=user_id, is_active=False)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="DEACTIVATE_USER",
        entity_type="USER",
        entity_id=user.id,
    )

    return {"message": f"User {user.username} deactivated successfully."}
