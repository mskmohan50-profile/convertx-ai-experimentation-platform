from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.experiment import Experiment
from app.models.landing_page import LandingPage
from app.models.page_variant import PageVariant
from app.schemas.experiment import PublicExperimentConfigResponse, PublicVariantRender
from app.schemas.landing_page import LandingPageTheme

router = APIRouter()


def _render(
    *,
    key: str,
    headline: str | None = None,
    description: str | None = None,
    cta_text: str | None = None,
    image_url: str | None = None,
    name: str | None = None,
    version: int | None = None,
) -> PublicVariantRender:
    return PublicVariantRender(
        variant_key=key,
        key=key,
        name=name or key.replace("_", " ").title(),
        headline=headline,
        subheadline=description,
        description=description,
        cta_text=cta_text,
        content={"image_url": image_url} if image_url else None,
        image_url=image_url,
        version=version,
    )


@router.get("/experiments/{slug}", response_model=PublicExperimentConfigResponse)
def get_public_experiment_config(slug: str, db: Session = Depends(get_db)) -> PublicExperimentConfigResponse:
    page = db.query(LandingPage).filter(LandingPage.slug == slug).first()
    if not page:
        raise HTTPException(status_code=404, detail="Landing page not found")

    exp = (
        db.query(Experiment)
        .filter(Experiment.landing_page_id == page.id)
        .order_by(Experiment.updated_at.desc(), Experiment.created_at.desc())
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="No experiment found for landing page")

    variants = (
        db.query(PageVariant)
        .filter(PageVariant.landing_page_id == page.id, PageVariant.is_current.is_(True))
        .order_by(PageVariant.variant_key.asc())
        .all()
    )
    render_variants = [
        _render(
            key=v.variant_key,
            headline=v.headline or page.headline,
            description=v.subheadline or (v.content or {}).get("description") or page.description,
            cta_text=v.cta_text or page.cta_text,
            image_url=(v.content or {}).get("image_url") or page.image_url,
            name=v.name,
            version=v.version,
        )
        for v in variants
    ]

    if not render_variants:
        # Experiments created in the web builder carry their variant copy in config.
        config = exp.config or {}
        for key in ("control_variant", "treatment_variant"):
            variant = config.get(key)
            if not isinstance(variant, dict) or not variant.get("key"):
                continue
            render_variants.append(
                _render(
                    key=str(variant["key"]),
                    headline=variant.get("headline") or page.headline,
                    description=variant.get("description") or page.description,
                    cta_text=variant.get("cta_text") or page.cta_text,
                    image_url=variant.get("image_url") or page.image_url,
                )
            )

    mode = settings.flagsmith_mode.lower() if settings.flagsmith_mode else "mock"
    mocked = mode != "real"
    return PublicExperimentConfigResponse(
        slug=slug,
        experiment_id=exp.id,
        flag_name=exp.flag_name or "",
        metric_event=exp.metric_event_name,
        variants=render_variants,
        mode="real" if mode == "real" else "mock",
        mocked=mocked,
        name=exp.name,
        page_id=page.id,
        status=exp.status,
        theme=LandingPageTheme.model_validate(page.theme or {}),
    )
