from typing import Optional, Dict, Any, List
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, model_validator


class LoginRequest(BaseModel):
    username: Optional[str] = Field(None, description="Username")
    email: Optional[str] = Field(None, description="Email or username")
    password: str = Field(..., min_length=1)

    @model_validator(mode="after")
    def populate_username_or_email(self):
        if not self.username and self.email:
            self.username = self.email
        elif not self.email and self.username:
            self.email = self.username
        if not self.username:
            raise ValueError("Either username or email must be provided.")
        return self


class UserResponse(BaseModel):
    id: str
    username: str
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: str
    is_active: bool = True
    is_superuser: bool = False
    permissions: List[str] = []

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    token: str
    expires_at: Optional[datetime] = None
    user: UserResponse
    ok: bool = True


class ProjectContextRequest(BaseModel):
    projectName: str = Field(..., description="Project name")
    projectLocation: str = Field(..., description="Project site location")
    contactPerson: Optional[str] = None
    referenceFile: Optional[str] = None
    referenceFileData: Optional[str] = None


class AccountUpdateRequest(BaseModel):
    currentPassword: str
    email: Optional[str] = None
    newPassword: Optional[str] = None


class TokenResponse(BaseModel):
    token: str
    user: Dict[str, Any]
    ok: bool = True
