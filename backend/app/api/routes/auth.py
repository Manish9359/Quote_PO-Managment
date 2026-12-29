"""
Authentication routes for session login, logout, profile retrieval,
and password management.
"""
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user, get_current_active_user
from app.models.user import User
from app.schemas.auth import LoginRequest, LoginResponse, UserResponse
from app.services.auth_service import AuthService
from app.services.audit_service import AuditService
from app.core.exceptions import AuthenticationError

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Authenticate user with username and password.
    Returns session token and sets secure HTTP-only cookie.
    """
    ip_address = request.client.host if request.client else None
    user_agent = request.headers.get("User-Agent")

    try:
        user, session = AuthService.authenticate_user(
            db=db,
            username=payload.username,
            password=payload.password,
            ip_address=ip_address,
            user_agent=user_agent,
        )
    except AuthenticationError as e:
        AuditService.log(
            db=db,
            action="LOGIN_FAILED",
            entity_type="USER",
            entity_id=payload.username,
            details={"ip": ip_address, "reason": str(e)},
            status="FAILURE",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )

    # Set secure cookies for both modern and legacy frontend clients
    response.set_cookie(
        key="qin_session",
        value=session.session_token,
        max_age=86400 * 7,
        httponly=True,
        samesite="lax",
        secure=False,  # Set to True in HTTPS production
    )
    response.set_cookie(
        key="sid",
        value=session.session_token,
        max_age=86400 * 7,
        httponly=True,
        samesite="lax",
        secure=False,
    )

    AuditService.log(
        db=db,
        actor_id=user.id,
        action="LOGIN_SUCCESS",
        entity_type="USER",
        entity_id=user.id,
        details={"ip": ip_address},
    )

    return LoginResponse(
        token=session.session_token,
        expires_at=session.expires_at,
        user=UserResponse(
            id=user.id,
            username=user.username,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            is_superuser=user.is_superuser,
            permissions=user.permissions or [],
        ),
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Invalidate current session and clear cookie.
    """
    token = request.cookies.get("qin_session") or request.cookies.get("sid")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1].strip()

    if token:
        AuthService.logout_session(db, token)

    response.delete_cookie(key="qin_session")
    response.delete_cookie(key="sid")

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="LOGOUT",
        entity_type="USER",
        entity_id=current_user.id,
    )

    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(
    current_user: User = Depends(get_current_active_user),
):
    """
    Get authenticated user's profile and RBAC permissions.
    """
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        is_active=current_user.is_active,
        is_superuser=current_user.is_superuser,
        permissions=current_user.permissions or [],
    )
