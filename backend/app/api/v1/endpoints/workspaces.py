from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.workspace import Workspace
from app.schemas.workspace import WorkspaceResponse, WorkspaceUpdateRequest

router = APIRouter()


def _get_current_workspace(db: Session, user: User) -> Workspace:
    ws = (
        db.query(Workspace)
        .filter(Workspace.owner_id == user.id)
        .order_by(Workspace.created_at.asc())
        .first()
    )
    if not ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return ws


@router.get("/current", response_model=WorkspaceResponse)
def get_current_workspace(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> WorkspaceResponse:
    return WorkspaceResponse.model_validate(_get_current_workspace(db, current_user))


@router.patch("/current", response_model=WorkspaceResponse)
def update_current_workspace(
    payload: WorkspaceUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WorkspaceResponse:
    ws = _get_current_workspace(db, current_user)
    ws.name = payload.name
    db.add(ws)
    db.commit()
    db.refresh(ws)
    return WorkspaceResponse.model_validate(ws)
