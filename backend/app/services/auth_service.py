"""
Authentication and user management service.
Handles credential verification (Argon2id + legacy scrypt), session creation/invalidation,
and user CRUD with RBAC role/permission assignments.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select, or_

from app.models.user import User, UserSession
from app.core.security import verify_password, hash_password, generate_session_token
from app.core.exceptions import (
    UnauthorizedException,
    NotFoundException,
    BadRequestException,
    ConflictException,
)
from app.core.config import settings
from app.core.permissions import get_default_permissions_for_role


class AuthService:
    @staticmethod
    def authenticate_user(
        db: Session,
        username: str,
        password: str,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> Tuple[User, UserSession]:
        """
        Authenticate user by username or email.
        Supports both modern Argon2id and legacy scrypt password hashes.
        Creates and returns a new UserSession.
        """
        clean_name = username.strip().lower()
        stmt = select(User).where(
            or_(
                User.username.ilike(clean_name),
                User.email.ilike(clean_name),
            )
        )
        user = db.execute(stmt).scalars().first()

        if not user or not user.is_active:
            raise UnauthorizedException("Invalid username or password.")

        if not verify_password(password, user.hashed_password, user.salt):
            raise UnauthorizedException("Invalid username or password.")

        # Create session
        token = generate_session_token()
        expires = datetime.now(timezone.utc) + timedelta(minutes=settings.SESSION_EXPIRE_MINUTES)
        session = UserSession(
            session_token=token,
            user_id=user.id,
            expires_at=expires,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.add(session)
        db.commit()
        db.refresh(session)

        return user, session

    @staticmethod
    def get_user_from_session(db: Session, token: str) -> Optional[User]:
        """Validate session token and return active user, or None if invalid/expired."""
        if not token:
            return None
        stmt = select(UserSession).where(UserSession.session_token == token)
        session = db.execute(stmt).scalars().first()
        if not session:
            return None

        # Check expiration
        now = datetime.now(timezone.utc)
        expires = session.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)

        if expires < now:
            db.delete(session)
            db.commit()
            return None

        return session.user

    @staticmethod
    def logout_session(db: Session, token: str) -> bool:
        """Invalidate a session token."""
        stmt = select(UserSession).where(UserSession.session_token == token)
        session = db.execute(stmt).scalars().first()
        if session:
            db.delete(session)
            db.commit()
            return True
        return False

    @staticmethod
    def list_users(db: Session) -> List[User]:
        """List all registered users ordered by username."""
        return list(db.execute(select(User).order_by(User.username.asc())).scalars().all())

    @staticmethod
    def create_user(
        db: Session,
        username: str,
        password: str,
        email: Optional[str] = None,
        full_name: Optional[str] = None,
        role: str = "Standard User",
        permissions: Optional[List[str]] = None,
        is_superuser: bool = False,
    ) -> User:
        """Create a new user with hashed password and role-based permissions."""
        clean_user = username.strip()
        clean_email = (email or f"{clean_user}@qin.local").strip().lower()

        existing = db.execute(
            select(User).where(or_(User.username == clean_user, User.email == clean_email))
        ).scalars().first()
        if existing:
            raise ConflictException(f"User with username '{clean_user}' or email '{clean_email}' already exists.")

        assigned_perms = permissions or get_default_permissions_for_role(role)
        is_admin = is_superuser or (role.lower() in ("admin", "administrator"))

        user = User(
            username=clean_user,
            email=clean_email,
            name=full_name or clean_user,
            designation="Engineering Specialist",
            role=role,
            hashed_password=hash_password(password),
            permissions=assigned_perms,
            is_active=True,
            is_superuser=is_admin,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def update_user(
        db: Session,
        user_id: str,
        full_name: Optional[str] = None,
        email: Optional[str] = None,
        password: Optional[str] = None,
        role: Optional[str] = None,
        permissions: Optional[List[str]] = None,
        is_active: Optional[bool] = None,
    ) -> User:
        """Update user properties."""
        user = db.get(User, user_id)
        if not user:
            raise NotFoundException(f"User not found with id '{user_id}'.")

        if full_name is not None:
            user.name = full_name.strip()
        if email is not None:
            clean_email = email.strip().lower()
            existing = db.execute(
                select(User).where(User.email == clean_email, User.id != user_id)
            ).scalars().first()
            if existing:
                raise ConflictException(f"User with email '{clean_email}' already exists.")
            user.email = clean_email
        if role is not None:
            user.role = role
            user.is_superuser = (role.lower() in ("admin", "administrator"))
            if permissions is None:
                user.permissions = get_default_permissions_for_role(role)
        if permissions is not None:
            user.permissions = permissions
        if is_active is not None:
            user.is_active = is_active
        if password is not None and password.strip():
            user.hashed_password = hash_password(password)
            user.salt = None

        db.commit()
        db.refresh(user)
        return user

    # Backward compatibility aliases
    authenticate = authenticate_user
    create_session = create_user
    get_user_by_token = get_user_from_session
    invalidate_session = logout_session
    get_all_users = list_users


auth_service = AuthService()
