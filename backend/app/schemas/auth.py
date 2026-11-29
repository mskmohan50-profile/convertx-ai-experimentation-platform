from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import ORMModel
from app.schemas.workspace import WorkspaceResponse


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=255)
    workspace_name: str | None = Field(default=None, max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserResponse(ORMModel):
    id: UUID
    email: EmailStr
    full_name: str | None
    is_active: bool
    created_at: datetime


class AuthResponse(BaseModel):
    """Supports both the core token contract and the web app's nested auth shape."""

    user: UserResponse
    workspace: WorkspaceResponse
    workspace_id: UUID
    access_token: str
    token_type: str = "bearer"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse | None = None
    workspace: WorkspaceResponse | None = None
    workspace_id: UUID | None = None


class MeResponse(UserResponse):
    """Flattened user fields plus nested objects for the web app."""

    user: UserResponse
    workspace: WorkspaceResponse
