from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import ORMModel


def _slugify(value: str) -> str:
    import re

    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "untitled-page"


class LandingPageTheme(BaseModel):
    """Validated, render-safe style settings shared by builder and public pages."""

    accent_color: str = Field(default="#6366f1", pattern=r"^#[0-9A-Fa-f]{6}$")
    accent_secondary_color: str = Field(default="#22d3ee", pattern=r"^#[0-9A-Fa-f]{6}$")
    background_color: str = Field(default="#0b0f19", pattern=r"^#[0-9A-Fa-f]{6}$")
    text_color: str = Field(default="#f8fafc", pattern=r"^#[0-9A-Fa-f]{6}$")
    layout: Literal["split", "centered"] = "split"
    image_position: Literal["right", "left"] = "right"
    font_family: Literal["inter", "geist"] = "inter"


class FrontendVariant(BaseModel):
    id: UUID | None = None
    key: str
    headline: str | None = None
    description: str | None = None
    cta_text: str | None = None
    image_url: str | None = None
    traffic_allocation: float | None = None


class FrontendVersion(BaseModel):
    id: UUID
    version: int
    headline: str | None = None
    description: str | None = None
    cta_text: str | None = None
    image_url: str | None = None
    created_at: datetime | None = None


class LandingPageCreate(BaseModel):
    slug: str = Field(min_length=1, max_length=255)
    title: str | None = Field(default=None, max_length=255)
    # Web builder alias for title.
    name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    headline: str | None = Field(default=None, max_length=500)
    cta_text: str | None = Field(default=None, max_length=255)
    image_url: str | None = Field(default=None, max_length=2000)
    theme: LandingPageTheme | None = None
    status: str = Field(default="draft", max_length=50)

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if not data.get("title") and data.get("name"):
            data["title"] = data["name"]
        if not data.get("name") and data.get("title"):
            data["name"] = data["title"]
        if not data.get("slug"):
            data["slug"] = _slugify(str(data.get("name") or data.get("title") or "untitled page"))
        return data


class LandingPageUpdate(BaseModel):
    slug: str | None = Field(default=None, min_length=1, max_length=255)
    title: str | None = Field(default=None, max_length=255)
    name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    headline: str | None = Field(default=None, max_length=500)
    cta_text: str | None = Field(default=None, max_length=255)
    image_url: str | None = Field(default=None, max_length=2000)
    theme: LandingPageTheme | None = None
    status: str | None = Field(default=None, max_length=50)


class LandingPageResponse(ORMModel):
    id: UUID
    workspace_id: UUID
    slug: str
    title: str
    description: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    headline: str | None = None
    cta_text: str | None = None
    image_url: str | None = None
    theme: LandingPageTheme = Field(default_factory=LandingPageTheme)
    # Web builder aliases and embedded relations.
    name: str | None = None
    variants: list[FrontendVariant] = Field(default_factory=list)
    versions: list[FrontendVersion] = Field(default_factory=list)
