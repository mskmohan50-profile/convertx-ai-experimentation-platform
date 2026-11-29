from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, computed_field, model_validator

from app.core.config import settings
from app.schemas.common import ORMModel
from app.schemas.landing_page import LandingPageTheme


class ExperimentCreate(BaseModel):
    landing_page_id: UUID | None = None
    # Web builder aliases.
    page_id: UUID | None = None
    name: str = Field(min_length=1, max_length=255)
    hypothesis: str | None = None
    metric_event_name: str | None = Field(default=None, min_length=1, max_length=255)
    metric_event: str | None = None
    variant_keys: list[str] | None = None
    flag_name: str | None = Field(default=None, max_length=255)
    control_variant: dict[str, Any] | None = None
    treatment_variant: dict[str, Any] | None = None
    traffic_allocation: int | float | None = None
    status: str | None = None
    slug: str | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if not data.get("landing_page_id") and data.get("page_id"):
            data["landing_page_id"] = data["page_id"]
        if not data.get("metric_event_name") and data.get("metric_event"):
            data["metric_event_name"] = data["metric_event"]
        if not data.get("metric_event_name"):
            data["metric_event_name"] = "signup_completed"
        if not data.get("variant_keys"):
            control = data.get("control_variant") or {}
            treatment = data.get("treatment_variant") or {}
            keys = [control.get("key"), treatment.get("key")]
            data["variant_keys"] = [str(k) for k in keys if k] or ["control", "treatment"]
        return data


class ExperimentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    hypothesis: str | None = None
    metric_event_name: str | None = Field(default=None, min_length=1, max_length=255)
    metric_event: str | None = None
    config: dict[str, Any] | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict) and not data.get("metric_event_name") and data.get("metric_event"):
            data = dict(data)
            data["metric_event_name"] = data["metric_event"]
        return data


class ExperimentRolloutRequest(BaseModel):
    rollout_percentage: int = Field(default=100, ge=0, le=100)
    variant_key: str | None = None
    confirmed: bool = False
    winner_variant_id: str | None = None


class ExperimentFinishRequest(BaseModel):
    confirmed: bool = True
    winner_variant_id: str | None = None


class ExperimentResponse(ORMModel):
    id: UUID
    landing_page_id: UUID
    name: str
    hypothesis: str | None
    status: str
    flag_name: str | None
    flagsmith_feature_id: int | None
    flagsmith_experiment_id: int | None
    flagsmith_metric_id: int | None
    metric_event_name: str
    variant_keys: list[str] | None
    flagsmith_variant_option_ids: dict[str, Any] | None
    config: dict[str, Any] | None
    created_at: datetime
    updated_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None
    slug: str | None = None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def page_id(self) -> UUID:
        return self.landing_page_id

    @computed_field  # type: ignore[prop-decorator]
    @property
    def metric_event(self) -> str:
        return self.metric_event_name

    @computed_field  # type: ignore[prop-decorator]
    @property
    def traffic_allocation(self) -> int | float:
        config = self.config or {}
        return config.get("traffic_allocation", 50)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def control_variant(self) -> dict[str, Any] | None:
        return (self.config or {}).get("control_variant")

    @computed_field  # type: ignore[prop-decorator]
    @property
    def treatment_variant(self) -> dict[str, Any] | None:
        return (self.config or {}).get("treatment_variant")

    @computed_field  # type: ignore[prop-decorator]
    @property
    def winner_variant_id(self) -> str | None:
        return (self.config or {}).get("winner_variant_id")

    @computed_field  # type: ignore[prop-decorator]
    @property
    def dashboard_url(self) -> str | None:
        if not settings.flagsmith_dashboard_url:
            return None
        base = settings.flagsmith_dashboard_url.rstrip("/")
        if settings.flagsmith_project_id and settings.flagsmith_environment_key and self.flagsmith_experiment_id:
            return (
                f"{base}/project/{settings.flagsmith_project_id}"
                f"/environment/{settings.flagsmith_environment_key}"
                f"/experiments/{self.flagsmith_experiment_id}"
            )
        return base


class ExperimentActionResponse(BaseModel):
    experiment: ExperimentResponse
    mode: Literal["real", "mock"]
    mocked: bool
    message: str
    flagsmith: dict[str, Any] | None = None


class PublicVariantRender(BaseModel):
    variant_key: str
    name: str | None = None
    headline: str | None = None
    subheadline: str | None = None
    cta_text: str | None = None
    content: dict[str, Any] | None = None
    version: int | None = None
    # Web aliases populated by the public endpoint.
    key: str | None = None
    description: str | None = None
    image_url: str | None = None


class PublicExperimentConfigResponse(BaseModel):
    slug: str
    experiment_id: UUID
    flag_name: str
    metric_event: str
    variants: list[PublicVariantRender]
    mode: Literal["real", "mock"]
    mocked: bool
    name: str | None = None
    page_id: UUID | None = None
    status: str | None = None
    theme: LandingPageTheme = Field(default_factory=LandingPageTheme)
