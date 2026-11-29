from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


class AIGenerateRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    landing_page_id: str | None = None
    # Web builder aliases.
    page_id: str | None = None
    kind: Literal["headline", "description", "cta", "full"] | None = None
    tone: str | None = Field(default=None, max_length=100)
    goal: str | None = Field(default=None, max_length=255)
    num_variants: int = Field(default=2, ge=1, le=5)

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if not data.get("landing_page_id") and data.get("page_id"):
            data["landing_page_id"] = str(data["page_id"])
        kind = data.get("kind")
        if kind and not data.get("goal"):
            data["goal"] = {
                "headline": "compelling headline",
                "description": "clear value description",
                "cta": "high-intent call to action",
                "full": "complete hero copy",
            }.get(kind, "conversion")
        if kind in {"headline", "description", "cta"} and not data.get("num_variants"):
            data["num_variants"] = 3
        return data


class GeneratedVariant(BaseModel):
    variant_key: str
    name: str
    headline: str
    subheadline: str | None = None
    cta_text: str | None = None
    content: dict[str, Any] | None = None


class AISuggestion(BaseModel):
    headline: str | None = None
    description: str | None = None
    cta_text: str | None = None
    image_url: str | None = None
    variant_key: str | None = None


class AIGenerateResponse(BaseModel):
    provider: Literal["ollama", "mock"]
    mocked: bool
    model: str | None = None
    variants: list[GeneratedVariant]
    raw: dict[str, Any] | None = None
    # Web builder view of the same variants (editable before saving).
    suggestions: list[AISuggestion] = Field(default_factory=list)
