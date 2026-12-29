from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field
from app.schemas.auth import UserResponse


class UserCreateRequest(BaseModel):
    username: str = Field(..., min_length=2)
    email: Optional[str] = None
    password: str = Field(..., min_length=4)
    full_name: Optional[str] = None
    role: str = Field(default="Standard User")
    permissions: Optional[List[str]] = None
    is_superuser: bool = False


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    permissions: Optional[List[str]] = None
    password: Optional[str] = None
    is_active: Optional[bool] = None


class ResetPasswordRequest(BaseModel):
    password: str = Field(..., min_length=4)
