from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.landing_page import LandingPage
from app.models.page_variant import PageVariant
from app.models.user import User
from app.models.workspace import Workspace
from app.schemas.landing_page import (
    FrontendVersion,
    LandingPageCreate,
    LandingPageResponse,
    LandingPageTheme,
    LandingPageUpdate,
)
from app.schemas.page_variant import PageVariantCreate, PageVariantResponse, PageVariantUpdate

router = APIRouter()


def _workspace(db: Session, user: User) -> Workspace:
    ws = db.query(Workspace).filter(Workspace.owner_id == user.id).order_by(Workspace.created_at.asc()).first()
    if not ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return ws


def _get_page(db: Session, workspace_id: UUID, page_id: UUID) -> LandingPage:
    page = (
        db.query(LandingPage)
        .filter(LandingPage.id == page_id, LandingPage.workspace_id == workspace_id)
        .first()
    )
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Landing page not found")
    return page


def _variant_response(variant: PageVariant) -> PageVariantResponse:
    content = variant.content or {}
    return PageVariantResponse.model_validate(variant).model_copy(
        update={
            "key": variant.variant_key,
            "description": variant.subheadline or content.get("description"),
            "image_url": content.get("image_url"),
            "traffic_allocation": content.get("traffic_allocation"),
        }
    )


def _page_response(page: LandingPage, db: Session) -> LandingPageResponse:
    response = LandingPageResponse(
        id=page.id,
        workspace_id=page.workspace_id,
        slug=page.slug,
        title=page.title,
        description=page.description,
        status=page.status,
        created_at=page.created_at,
        updated_at=page.updated_at,
        headline=page.headline,
        cta_text=page.cta_text,
        image_url=page.image_url,
        theme=LandingPageTheme.model_validate(page.theme or {}),
        name=page.title,
    )
    variants = (
        db.query(PageVariant)
        .filter(PageVariant.landing_page_id == page.id)
        .order_by(PageVariant.variant_key.asc(), PageVariant.version.asc())
        .all()
    )
    response.variants = [_variant_response(v) for v in variants if v.is_current]
    response.versions = [
        FrontendVersion(
            id=v.id,
            version=v.version,
            headline=v.headline,
            description=v.subheadline,
            cta_text=v.cta_text,
            image_url=(v.content or {}).get("image_url"),
            created_at=v.created_at,
        )
        for v in variants
    ]
    return response


def _create_control_version(
    db: Session,
    page: LandingPage,
    *,
    headline: str | None,
    subheadline: str | None,
    cta_text: str | None,
    content: dict,
) -> PageVariant:
    """Append a new immutable control version instead of overwriting a row."""
    current = (
        db.query(PageVariant)
        .filter(
            PageVariant.landing_page_id == page.id,
            PageVariant.variant_key == "control",
            PageVariant.is_current.is_(True),
        )
        .order_by(PageVariant.version.desc())
        .first()
    )
    if current:
        db.query(PageVariant).filter(
            PageVariant.landing_page_id == page.id,
            PageVariant.variant_key == "control",
            PageVariant.is_current.is_(True),
        ).update({"is_current": False})
        version = current.version + 1
    else:
        version = 1
    merged_content = dict(content)
    variant = PageVariant(
        landing_page_id=page.id,
        variant_key="control",
        name="Control",
        headline=headline if headline is not None else (current.headline if current else None),
        subheadline=subheadline if subheadline is not None else (current.subheadline if current else None),
        cta_text=cta_text if cta_text is not None else (current.cta_text if current else None),
        content=merged_content or None,
        version=version,
        is_current=True,
    )
    db.add(variant)
    return variant


@router.post("", response_model=LandingPageResponse, status_code=status.HTTP_201_CREATED)
def create_landing_page(
    payload: LandingPageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LandingPageResponse:
    ws = _workspace(db, current_user)
    existing = db.query(LandingPage).filter(LandingPage.slug == payload.slug).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Slug already exists")
    content: dict = {}
    if payload.image_url:
        content["image_url"] = payload.image_url
    page = LandingPage(
        workspace_id=ws.id,
        slug=payload.slug,
        title=payload.title or payload.name or "Untitled landing page",
        description=payload.description,
        headline=payload.headline,
        cta_text=payload.cta_text,
        image_url=payload.image_url,
        theme=payload.theme.model_dump() if payload.theme else {},
        status=payload.status,
    )
    db.add(page)
    db.flush()
    if payload.headline or payload.cta_text or payload.description or payload.image_url:
        _create_control_version(
            db,
            page,
            headline=payload.headline,
            subheadline=payload.description,
            cta_text=payload.cta_text,
            content=content,
        )
    db.commit()
    db.refresh(page)
    return _page_response(page, db)


@router.get("", response_model=list[LandingPageResponse])
def list_landing_pages(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> list[LandingPageResponse]:
    ws = _workspace(db, current_user)
    pages = db.query(LandingPage).filter(LandingPage.workspace_id == ws.id).order_by(LandingPage.created_at.desc()).all()
    return [_page_response(p, db) for p in pages]


@router.get("/{page_id}", response_model=LandingPageResponse)
def get_landing_page(
    page_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> LandingPageResponse:
    ws = _workspace(db, current_user)
    page = _get_page(db, ws.id, page_id)
    return _page_response(page, db)


@router.patch("/{page_id}", response_model=LandingPageResponse)
def update_landing_page(
    page_id: UUID,
    payload: LandingPageUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LandingPageResponse:
    ws = _workspace(db, current_user)
    page = _get_page(db, ws.id, page_id)
    data = payload.model_dump(exclude_unset=True)

    if "slug" in data and data["slug"] and data["slug"] != page.slug:
        exists = db.query(LandingPage).filter(LandingPage.slug == data["slug"], LandingPage.id != page.id).first()
        if exists:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Slug already exists")
        page.slug = data["slug"]

    if data.get("name") and not data.get("title"):
        data["title"] = data["name"]

    for field in ("title", "description", "headline", "cta_text", "image_url", "status"):
        if field in data and data[field] is not None:
            setattr(page, field, data[field])

    if isinstance(data.get("theme"), dict):
        page.theme = LandingPageTheme.model_validate(data["theme"]).model_dump()

    content_fields = {"headline", "description", "cta_text", "image_url"}
    if content_fields.intersection(data.keys()):
        content = dict(page.image_url and {"image_url": page.image_url} or {})
        _create_control_version(
            db,
            page,
            headline=page.headline,
            subheadline=page.description,
            cta_text=page.cta_text,
            content=content,
        )

    db.add(page)
    db.commit()
    db.refresh(page)
    return _page_response(page, db)


@router.delete("/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_landing_page(
    page_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> None:
    ws = _workspace(db, current_user)
    page = _get_page(db, ws.id, page_id)
    db.delete(page)
    db.commit()


# --- Page variants (CRUD + versioning) ---

def _get_variant(db: Session, page_id: UUID, variant_id: UUID) -> PageVariant:
    variant = db.query(PageVariant).filter(PageVariant.id == variant_id, PageVariant.landing_page_id == page_id).first()
    if not variant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page variant not found")
    return variant


@router.post("/{page_id}/variants", response_model=PageVariantResponse, status_code=status.HTTP_201_CREATED)
def create_page_variant(
    page_id: UUID,
    payload: PageVariantCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PageVariantResponse:
    ws = _workspace(db, current_user)
    _get_page(db, ws.id, page_id)
    variant = PageVariant(
        landing_page_id=page_id,
        variant_key=payload.resolved_key,
        name=payload.name or payload.resolved_key.replace("_", " ").title(),
        headline=payload.headline,
        subheadline=payload.subheadline,
        cta_text=payload.cta_text,
        content=payload.content,
        version=1,
        is_current=True,
    )
    db.add(variant)
    db.commit()
    db.refresh(variant)
    return _variant_response(variant)


@router.get("/{page_id}/variants", response_model=list[PageVariantResponse])
def list_page_variants(
    page_id: UUID,
    current_only: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[PageVariantResponse]:
    ws = _workspace(db, current_user)
    _get_page(db, ws.id, page_id)
    q = db.query(PageVariant).filter(PageVariant.landing_page_id == page_id)
    if current_only:
        q = q.filter(PageVariant.is_current.is_(True))
    variants = q.order_by(PageVariant.variant_key.asc(), PageVariant.version.desc()).all()
    return [_variant_response(v) for v in variants]


@router.get("/{page_id}/variants/{variant_id}", response_model=PageVariantResponse)
def get_page_variant(
    page_id: UUID,
    variant_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PageVariantResponse:
    ws = _workspace(db, current_user)
    _get_page(db, ws.id, page_id)
    variant = _get_variant(db, page_id, variant_id)
    return _variant_response(variant)


@router.patch("/{page_id}/variants/{variant_id}", response_model=PageVariantResponse)
def update_page_variant_versioned(
    page_id: UUID,
    variant_id: UUID,
    payload: PageVariantUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PageVariantResponse:
    """Versioning: creates a new version row, does not destructively overwrite."""
    ws = _workspace(db, current_user)
    _get_page(db, ws.id, page_id)
    old = _get_variant(db, page_id, variant_id)

    db.query(PageVariant).filter(
        PageVariant.landing_page_id == page_id,
        PageVariant.variant_key == old.variant_key,
        PageVariant.is_current.is_(True),
    ).update({"is_current": False})

    data = payload.model_dump(exclude_unset=True)
    content = dict(old.content or {})
    if "content" in data and isinstance(data["content"], dict):
        content.update(data["content"])
    new_variant = PageVariant(
        landing_page_id=page_id,
        variant_key=old.variant_key,
        name=data.get("name", old.name),
        headline=data.get("headline", old.headline),
        subheadline=data.get("subheadline", old.subheadline),
        cta_text=data.get("cta_text", old.cta_text),
        content=content or None,
        version=old.version + 1,
        is_current=True,
    )
    db.add(new_variant)
    db.commit()
    db.refresh(new_variant)
    return _variant_response(new_variant)


@router.delete("/{page_id}/variants/{variant_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_page_variant(
    page_id: UUID,
    variant_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    ws = _workspace(db, current_user)
    _get_page(db, ws.id, page_id)
    variant = _get_variant(db, page_id, variant_id)
    db.delete(variant)
    db.commit()
