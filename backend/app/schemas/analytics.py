from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class ConvertXEventCounts(BaseModel):
    label: str = "ConvertX event store (not Flagsmith results)"
    mode: Literal["real", "simulated"]
    experiment_id: UUID
    total_events: int
    unique_visitors: int
    by_event_name: dict[str, int]
    by_variant: dict[str, dict[str, int]]
    note: str = "These counts come from the ConvertX Postgres event store and are not Flagsmith Bayesian results."


class FlagsmithAnalyticsSource(BaseModel):
    label: str = "Flagsmith-sourced results (documented GET .../results/ endpoint)"
    status: Literal["available", "unavailable", "pending", "mocked"]
    dashboard_url: str | None = None
    fetched_at: str | None = None
    results: dict[str, Any] | None = None
    note: str


# Web-app view shapes. These are projections of the fields above; no new
# statistics are computed locally.
class ConvertXVariantMetric(BaseModel):
    key: str
    visitors: int
    conversions: int
    conversion_rate: float | None = None


class TimelinePoint(BaseModel):
    date: str
    visitors: int = 0
    conversions: int = 0
    events: int = 0


class ConvertXView(BaseModel):
    variants: list[ConvertXVariantMetric] = Field(default_factory=list)
    timeline: list[TimelinePoint] = Field(default_factory=list)


class FlagsmithStatisticsView(BaseModel):
    chance_to_win: float | None = None
    winner: str | None = None
    lift: float | None = None
    recommendation: str | None = None
    credible_interval: list[float] | None = None


class FlagsmithVariantView(BaseModel):
    id: str | None = None
    variant_id: str | None = None
    key: str | None = None
    name: str | None = None
    evaluations: int | None = None
    conversions: int | None = None
    conversion_rate: float | None = None


class FlagsmithView(BaseModel):
    available: bool = False
    source: str | None = None
    variants: list[FlagsmithVariantView] = Field(default_factory=list)
    statistics: FlagsmithStatisticsView | None = None
    as_of: str | None = None
    dashboard_url: str | None = None


class AnalyticsResponse(BaseModel):
    experiment_id: UUID
    mode: Literal["real", "simulated"]
    convertx_event_store: ConvertXEventCounts
    flagsmith_results: FlagsmithAnalyticsSource
    merged: bool = False
    warning: str = "Simulated and real data are never merged."
    # Web-app aliases derived strictly from the two sources above.
    convertx: ConvertXView = Field(default_factory=ConvertXView)
    flagsmith: FlagsmithView = Field(default_factory=FlagsmithView)
    simulated: bool = False


class SimulationRequest(BaseModel):
    seed: int = Field(default=42, ge=0)
    visitors: int = Field(default=100, ge=1, le=5000)
    conversion_rate_control: float = Field(default=0.1, ge=0, le=1)
    conversion_rate_treatment: float = Field(default=0.15, ge=0, le=1)
    metric_event_name: str | None = None


class SimulationResponse(BaseModel):
    experiment_id: UUID
    seed: int
    is_simulated: bool = True
    generated_events: int
    deduplicated: int
    mode: str = "simulated"
