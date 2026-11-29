from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models.user import User
from app.models.workspace import Workspace
from app.schemas.auth import AuthResponse, LoginRequest, MeResponse, RegisterRequest, TokenResponse, UserResponse
from app.schemas.workspace import WorkspaceResponse

router = APIRouter()


def _workspace_for_user(db: Session, user: User) -> Workspace:
    ws = (
        db.query(Workspace)
        .filter(Workspace.owner_id == user.id)
        .order_by(Workspace.created_at.asc())
        .first()
    )
    if not ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return ws


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> AuthResponse:
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
    )
    db.add(user)
    db.flush()  # get user.id

    workspace = Workspace(
        name=payload.workspace_name or f"{payload.full_name or payload.email.split('@')[0]}'s Workspace",
        owner_id=user.id,
    )
    db.add(workspace)
    db.commit()
    db.refresh(user)
    db.refresh(workspace)

    token = create_access_token(user.id)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        workspace=WorkspaceResponse.model_validate(workspace),
        workspace_id=workspace.id,
        access_token=token,
        token_type="bearer",
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is inactive")
    workspace = _workspace_for_user(db, user)
    return TokenResponse(
        access_token=create_access_token(user.id),
        token_type="bearer",
        user=UserResponse.model_validate(user),
        workspace=WorkspaceResponse.model_validate(workspace),
        workspace_id=workspace.id,
    )


@router.get("/me", response_model=MeResponse)
def me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MeResponse:
    user_data = UserResponse.model_validate(current_user)
    return MeResponse(
        **user_data.model_dump(),
        user=user_data,
        workspace=WorkspaceResponse.model_validate(_workspace_for_user(db, current_user)),
    )
