from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.experiment import Experiment
from app.models.experiment_event import ExperimentEvent
from app.models.landing_page import LandingPage
from app.models.user import User
from app.models.workspace import Workspace
from app.schemas.analytics import (
    AnalyticsResponse,
    ConvertXEventCounts,
    ConvertXVariantMetric,
    ConvertXView,
    FlagsmithAnalyticsSource,
    FlagsmithStatisticsView,
    FlagsmithVariantView,
    FlagsmithView,
    TimelinePoint,
)
from app.services.flagsmith import FlagsmithServiceError, get_flagsmith_service

router = APIRouter()


def _workspace(db: Session, user: User) -> Workspace:
    ws = db.query(Workspace).filter(Workspace.owner_id == user.id).order_by(Workspace.created_at.asc()).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return ws


def _get_experiment(db: Session, workspace_id: UUID, experiment_id: UUID) -> Experiment:
    exp = (
        db.query(Experiment)
        .join(LandingPage, Experiment.landing_page_id == LandingPage.id)
        .filter(Experiment.id == experiment_id, LandingPage.workspace_id == workspace_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return exp


def _dashboard_link(exp: Experiment) -> str | None:
    if not (settings.flagsmith_dashboard_url and settings.flagsmith_project_id and settings.flagsmith_environment_key and exp.flagsmith_experiment_id):
        return settings.flagsmith_dashboard_url or None
    base = settings.flagsmith_dashboard_url.rstrip("/")
    return (
        f"{base}/project/{settings.flagsmith_project_id}/environment/{settings.flagsmith_environment_key}"
        f"/experiments/{exp.flagsmith_experiment_id}"
    )


@router.get("/experiments/{experiment_id}/analytics", response_model=AnalyticsResponse)
def get_experiment_analytics(
    experiment_id: UUID,
    mode: str = Query(default="real", pattern="^(real|simulated)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyticsResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)

    is_simulated = mode == "simulated"
    base_q = db.query(ExperimentEvent).filter(
        ExperimentEvent.experiment_id == exp.id,
        ExperimentEvent.is_simulated.is_(is_simulated),
    )

    total_events = base_q.with_entities(func.count(ExperimentEvent.id)).scalar() or 0
    unique_visitors = base_q.with_entities(func.count(func.distinct(ExperimentEvent.visitor_id))).scalar() or 0

    by_event_rows = (
        base_q.with_entities(ExperimentEvent.event_name, func.count(ExperimentEvent.id))
        .group_by(ExperimentEvent.event_name)
        .all()
    )
    by_event_name = {name: int(count) for name, count in by_event_rows}

    by_variant_rows = (
        base_q.with_entities(ExperimentEvent.variant_key, ExperimentEvent.event_name, func.count(ExperimentEvent.id))
        .group_by(ExperimentEvent.variant_key, ExperimentEvent.event_name)
        .all()
    )
    by_variant: dict[str, dict[str, int]] = {}
    for variant_key, event_name, count in by_variant_rows:
        vk = variant_key or "unknown"
        by_variant.setdefault(vk, {})[event_name] = int(count)

    convertx = ConvertXEventCounts(
        label="ConvertX event store (not Flagsmith results)",
        mode="simulated" if is_simulated else "real",
        experiment_id=exp.id,
        total_events=int(total_events),
        unique_visitors=int(unique_visitors),
        by_event_name=by_event_name,
        by_variant=by_variant,
        note="These counts come from the ConvertX Postgres event store and are not Flagsmith Bayesian results.",
    )

    timeline_rows = (
        base_q.with_entities(
            func.date(ExperimentEvent.event_timestamp), ExperimentEvent.event_name, func.count(ExperimentEvent.id)
        )
        .group_by(func.date(ExperimentEvent.event_timestamp), ExperimentEvent.event_name)
        .all()
    )
    timeline_map: dict[str, TimelinePoint] = {}
    for day, event_name, count in timeline_rows:
        point = timeline_map.setdefault(str(day), TimelinePoint(date=str(day)))
        point.events += int(count)
        if event_name == "page_view":
            point.visitors += int(count)
        if event_name == exp.metric_event_name:
            point.conversions += int(count)
    timeline = [timeline_map[key] for key in sorted(timeline_map)]

    convertx_view = ConvertXView(
        variants=[
            ConvertXVariantMetric(
                key=variant_key,
                visitors=int(counts.get("page_view", 0)),
                conversions=int(counts.get(exp.metric_event_name, 0)),
                conversion_rate=(
                    counts.get(exp.metric_event_name, 0) / counts["page_view"] if counts.get("page_view", 0) else None
                ),
            )
            for variant_key, counts in by_variant.items()
        ],
        timeline=timeline,
    )

    flagsmith_source = _fetch_flagsmith_results(exp)
    return AnalyticsResponse(
        experiment_id=exp.id,
        mode="simulated" if is_simulated else "real",
        convertx_event_store=convertx,
        flagsmith_results=flagsmith_source,
        merged=False,
        warning="Simulated and real data are never merged.",
        convertx=convertx_view,
        flagsmith=_flagsmith_view(flagsmith_source),
        simulated=is_simulated,
    )


def _flagsmith_view(source: FlagsmithAnalyticsSource) -> FlagsmithView:
    """Project Flagsmith API fields only; never compute statistics locally."""
    data = source.results or {}
    raw_variants = data.get("variants") or data.get("variant_results") or []
    variants: list[FlagsmithVariantView] = []
    for item in raw_variants if isinstance(raw_variants, list) else []:
        if not isinstance(item, dict):
            continue
        raw_key = item.get("variant") or item.get("key") or item.get("name")
        if isinstance(raw_key, dict):
            raw_key = raw_key.get("key") or raw_key.get("name")
        variants.append(
            FlagsmithVariantView(
                id=str(item.get("id") or item.get("variant_id") or "") or None,
                variant_id=str(item.get("variant_id") or item.get("id") or "") or None,
                key=str(raw_key) if raw_key is not None else None,
                name=item.get("name"),
                evaluations=item.get("evaluations") if isinstance(item.get("evaluations"), int) else None,
                conversions=item.get("conversions") if isinstance(item.get("conversions"), int) else None,
                conversion_rate=item.get("conversion_rate") if isinstance(item.get("conversion_rate"), (int, float)) else None,
            )
        )

    raw_stats = data.get("statistics") if isinstance(data, dict) else None
    stats = None
    if isinstance(raw_stats, dict):
        stats = FlagsmithStatisticsView(
            chance_to_win=raw_stats.get("chance_to_win") if isinstance(raw_stats.get("chance_to_win"), (int, float)) else None,
            winner=raw_stats.get("winner") if isinstance(raw_stats.get("winner"), str) else None,
            lift=raw_stats.get("lift") if isinstance(raw_stats.get("lift"), (int, float)) else None,
            recommendation=raw_stats.get("recommendation") if isinstance(raw_stats.get("recommendation"), str) else None,
            credible_interval=raw_stats.get("credible_interval") if isinstance(raw_stats.get("credible_interval"), list) else None,
        )
    return FlagsmithView(
        available=source.status == "available",
        source=source.label,
        variants=variants,
        statistics=stats,
        as_of=source.fetched_at,
        dashboard_url=source.dashboard_url,
    )


def _fetch_flagsmith_results(exp: Experiment) -> FlagsmithAnalyticsSource:
    dashboard_url = _dashboard_link(exp)
    svc = get_flagsmith_service()

    if not exp.flagsmith_experiment_id:
        return FlagsmithAnalyticsSource(
            label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
            status="unavailable",
            dashboard_url=dashboard_url,
            results=None,
            note="No Flagsmith experiment ID. Create/start experiment first. Results, if any, are available in Flagsmith dashboard.",
        )

    env_key = settings.flagsmith_environment_key
    if svc.mode == "real" and not env_key:
        return FlagsmithAnalyticsSource(
            label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
            status="unavailable",
            dashboard_url=dashboard_url,
            results=None,
            note="FLAGSMITH_ENVIRONMENT_KEY missing; cannot fetch documented GET .../results/ endpoint.",
        )

    try:
        # Only documented endpoint: GET .../experiments/{experiment_id}/results/
        data = svc.get_results(env_key, int(exp.flagsmith_experiment_id))
    except FlagsmithServiceError as exc:
        return FlagsmithAnalyticsSource(
            label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
            status="unavailable",
            dashboard_url=dashboard_url,
            results={"error": exc.detail, "status_code": exc.status_code},
            note="Flagsmith API unavailable or returned error. Results available in Flagsmith dashboard only; no local Bayesian computation performed.",
        )

    if svc.mocked:
        return FlagsmithAnalyticsSource(
            label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
            status="mocked",
            dashboard_url=dashboard_url,
            fetched_at=datetime.now(timezone.utc).isoformat(),
            results=data,
            note="MOCKED: no real Flagsmith Bayesian results. In real mode this uses only GET .../results/; if null/pending, dashboard link only.",
        )

    # Real mode: if absent/null, return dashboard link only
    has_stats = isinstance(data, dict) and any(k in data for k in ("statistics", "results", "variants"))
    stats = data.get("statistics") if isinstance(data, dict) else None
    if data is None or (isinstance(data, dict) and not has_stats and not stats):
        return FlagsmithAnalyticsSource(
            label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
            status="pending",
            dashboard_url=dashboard_url,
            fetched_at=datetime.now(timezone.utc).isoformat(),
            results=None,
            note="Flagsmith results pending/null. Results available in Flagsmith dashboard; no local Bayesian computation performed.",
        )

    return FlagsmithAnalyticsSource(
        label="Flagsmith-sourced results (documented GET .../results/ endpoint)",
        status="available",
        dashboard_url=dashboard_url,
        fetched_at=datetime.now(timezone.utc).isoformat(),
        results=data,
        note="Fetched from documented Flagsmith GET .../results/ endpoint only. No local Bayesian computation performed.",
    )
