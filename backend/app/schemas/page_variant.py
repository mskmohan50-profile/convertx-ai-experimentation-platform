from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import ORMModel


class PageVariantCreate(BaseModel):
    variant_key: str | None = Field(default=None, min_length=1, max_length=100)
    # Web builder aliases.
    key: str | None = Field(default=None, min_length=1, max_length=100)
    name: str | None = Field(default=None, max_length=255)
    headline: str | None = Field(default=None, max_length=500)
    description: str | None = None
    subheadline: str | None = None
    cta_text: str | None = Field(default=None, max_length=255)
    image_url: str | None = Field(default=None, max_length=2000)
    content: dict[str, Any] | None = None
    traffic_allocation: float | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if not data.get("variant_key") and data.get("key"):
            data["variant_key"] = data["key"]
        key = str(data.get("variant_key") or "variant")
        if not data.get("name"):
            data["name"] = key.replace("_", " ").title()
        if data.get("subheadline") is None and data.get("description") is not None:
            data["subheadline"] = data["description"]
        content = dict(data.get("content") or {})
        if data.get("image_url") is not None:
            content["image_url"] = data["image_url"]
        if data.get("traffic_allocation") is not None:
            content["traffic_allocation"] = data["traffic_allocation"]
        if content:
            data["content"] = content
        return data

    @property
    def resolved_key(self) -> str:
        return str(self.variant_key or self.key or "variant")


class PageVariantUpdate(BaseModel):
    # Creates a new version row (non-destructive versioning).
    name: str | None = Field(default=None, min_length=1, max_length=255)
    headline: str | None = Field(default=None, max_length=500)
    description: str | None = None
    subheadline: str | None = None
    cta_text: str | None = Field(default=None, max_length=255)
    image_url: str | None = Field(default=None, max_length=2000)
    content: dict[str, Any] | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if data.get("subheadline") is None and data.get("description") is not None:
            data["subheadline"] = data["description"]
        content = dict(data.get("content") or {})
        if data.get("image_url") is not None:
            content["image_url"] = data["image_url"]
        if content:
            data["content"] = content
        return data


class PageVariantResponse(ORMModel):
    id: UUID
    landing_page_id: UUID
    variant_key: str
    name: str
    headline: str | None
    subheadline: str | None
    cta_text: str | None
    content: dict[str, Any] | None
    version: int
    is_current: bool
    created_at: datetime
    # Web builder aliases; populated by the endpoint helper.
    key: str | None = None
    description: str | None = None
    image_url: str | None = None
    traffic_allocation: float | None = None
