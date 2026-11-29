from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.experiment import Experiment
from app.models.experiment_event import ExperimentEvent
from app.models.landing_page import LandingPage
from app.models.user import User
from app.models.visitor import Visitor
from app.models.workspace import Workspace
from app.schemas.analytics import SimulationRequest, SimulationResponse
from app.schemas.experiment import (
    ExperimentActionResponse,
    ExperimentCreate,
    ExperimentFinishRequest,
    ExperimentResponse,
    ExperimentRolloutRequest,
    ExperimentUpdate,
)
from app.services.flagsmith import FlagsmithServiceError, get_flagsmith_service

router = APIRouter()


def _workspace(db: Session, user: User) -> Workspace:
    ws = db.query(Workspace).filter(Workspace.owner_id == user.id).order_by(Workspace.created_at.asc()).first()
    if not ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return ws


def _get_experiment(db: Session, workspace_id: UUID, experiment_id: UUID) -> Experiment:
    exp = (
        db.query(Experiment)
        .join(LandingPage, Experiment.landing_page_id == LandingPage.id)
        .filter(Experiment.id == experiment_id, LandingPage.workspace_id == workspace_id)
        .first()
    )
    if not exp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Experiment not found")
    return exp


def _flagsmith_error(exc: FlagsmithServiceError) -> HTTPException:
    # Standard HTTP states/errors including 429 rate-limit mapping from Flagsmith.
    status_code = exc.status_code if 400 <= exc.status_code < 600 else 502
    return HTTPException(status_code=status_code, detail={"message": exc.detail, "flagsmith": exc.payload})


def _experiment_response(db: Session, exp: Experiment) -> ExperimentResponse:
    page = db.get(LandingPage, exp.landing_page_id)
    return ExperimentResponse(
        id=exp.id,
        landing_page_id=exp.landing_page_id,
        name=exp.name,
        hypothesis=exp.hypothesis,
        status=exp.status,
        flag_name=exp.flag_name,
        flagsmith_feature_id=exp.flagsmith_feature_id,
        flagsmith_experiment_id=exp.flagsmith_experiment_id,
        flagsmith_metric_id=exp.flagsmith_metric_id,
        metric_event_name=exp.metric_event_name,
        variant_keys=exp.variant_keys,
        flagsmith_variant_option_ids=exp.flagsmith_variant_option_ids,
        config=exp.config,
        created_at=exp.created_at,
        updated_at=exp.updated_at,
        started_at=exp.started_at,
        finished_at=exp.finished_at,
        slug=page.slug if page else None,
    )


def _verify_warehouse() -> None:
    """Documented dashboard-only setup must exist before native experiments."""
    svc = get_flagsmith_service()
    if svc.mode != "real":
        return
    env_key = settings.flagsmith_environment_key
    if not env_key:
        raise HTTPException(status_code=503, detail="FLAGSMITH_ENVIRONMENT_KEY required in real mode")
    try:
        connections = svc.get_warehouse_connections(env_key)
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    if not connections:
        raise HTTPException(
            status_code=503,
            detail=(
                "Flagsmith warehouse is not connected. Enable the managed warehouse in "
                "Environment Settings → Warehouse, then retry. ConvertX does not invent an enable endpoint."
            ),
        )


def _resolve_winner_option(exp: Experiment, winner: str) -> int:
    """Accept a variant key, a numeric Flagsmith mv-option id, or a stored winner."""
    option_ids = exp.flagsmith_variant_option_ids or {}
    if winner in option_ids:
        return int(option_ids[winner])
    try:
        numeric = int(winner)
    except (TypeError, ValueError):
        numeric = None
    if numeric is not None and numeric in {int(v) for v in option_ids.values()}:
        return numeric
    raise HTTPException(status_code=400, detail=f"Unknown winner_variant_id '{winner}'")


def _ensure_flag_for_experiment(db: Session, exp: Experiment) -> dict:
    """Create or configure a multivariate Flagsmith flag through documented endpoints."""
    svc = get_flagsmith_service()
    ctx = svc.context()
    project_id = settings.flagsmith_project_id or 0
    env_key = settings.flagsmith_environment_key
    env_id = settings.flagsmith_environment_id or 0

    if svc.mode == "real" and (not project_id or not env_key):
        raise HTTPException(status_code=503, detail="FLAGSMITH_PROJECT_ID and FLAGSMITH_ENVIRONMENT_KEY are required in real mode")

    flag_name = exp.flag_name or f"convertx_{str(exp.landing_page_id).replace('-', '')[:8]}_{str(exp.id).replace('-', '')[:8]}"
    exp.flag_name = flag_name

    # Find existing multivariate flag: GET /api/v1/projects/{project_pk}/features/
    feature = None
    try:
        features = svc.list_features(project_id, environment=env_id, search=flag_name, type="MULTIVARIATE")
        for f in features:
            if f.get("name") == flag_name:
                feature = f
                break
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc

    # Create feature if missing: POST /api/v1/projects/{project_pk}/features/
    if feature is None:
        try:
            feature = svc.create_feature(
                project_id,
                {
                    "name": flag_name,
                    "type": "MULTIVARIATE",
                    "default_enabled": True,
                    "initial_value": "control",
                    "description": f"ConvertX experiment {exp.id}",
                },
            )
        except FlagsmithServiceError as exc:
            raise _flagsmith_error(exc) from exc

    feature_id = int(feature["id"])
    exp.flagsmith_feature_id = feature_id

    # Ensure mv-options for all variant keys: GET/POST .../mv-options/
    try:
        existing_opts = svc.list_mv_options(project_id, feature_id)
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc

    existing_by_key = {str(o.get("string_value") or o.get("key")): o for o in existing_opts}
    variant_keys = exp.variant_keys or ["control", "treatment"]
    option_ids: dict[str, int] = {}
    for key in variant_keys:
        if key in existing_by_key:
            option_ids[key] = int(existing_by_key[key]["id"])
            continue
        try:
            created = svc.create_mv_option(
                project_id,
                feature_id,
                {
                    "feature": feature_id,
                    "type": "unicode",
                    "string_value": key,
                    "default_percentage_allocation": 0,
                    "key": key,
                },
            )
        except FlagsmithServiceError as exc:
            raise _flagsmith_error(exc) from exc
        option_ids[key] = int(created["id"])

    exp.flagsmith_variant_option_ids = option_ids
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return {"feature": feature, "option_ids": option_ids, "mode": svc.mode, "mocked": svc.mocked}


def _ensure_metric(db: Session, exp: Experiment) -> int | None:
    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key
    if svc.mode == "real" and not env_key:
        raise HTTPException(status_code=503, detail="FLAGSMITH_ENVIRONMENT_KEY required in real mode")
    if exp.flagsmith_metric_id:
        return exp.flagsmith_metric_id

    try:
        metrics = svc.list_experiment_metrics(env_key, q=exp.metric_event_name)
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    for m in metrics:
        if m.get("name") == exp.metric_event_name or m.get("event_name") == exp.metric_event_name:
            exp.flagsmith_metric_id = int(m["id"])
            db.add(exp)
            db.commit()
            db.refresh(exp)
            return exp.flagsmith_metric_id

    try:
        created = svc.create_experiment_metric(
            env_key,
            {
                "name": exp.metric_event_name,
                "aggregation": "occurrence",
                "direction": "up",
                "definition": {"version": 1, "event": exp.metric_event_name},
            },
        )
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    exp.flagsmith_metric_id = int(created["id"])
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return exp.flagsmith_metric_id


@router.post("", response_model=ExperimentActionResponse, status_code=status.HTTP_201_CREATED)
def create_experiment(
    payload: ExperimentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExperimentActionResponse:
    ws = _workspace(db, current_user)
    if not payload.landing_page_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="landing_page_id/page_id is required")
    page = db.query(LandingPage).filter(LandingPage.id == payload.landing_page_id, LandingPage.workspace_id == ws.id).first()
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Landing page not found")

    flag_name = payload.flag_name or f"convertx_{page.slug}_{payload.name}".lower().replace(" ", "_")[:200]
    config = {
        "control_variant": payload.control_variant,
        "treatment_variant": payload.treatment_variant,
        "traffic_allocation": payload.traffic_allocation if payload.traffic_allocation is not None else 50,
    }
    exp = Experiment(
        landing_page_id=page.id,
        name=payload.name,
        hypothesis=payload.hypothesis,
        status=payload.status or "draft",
        flag_name=flag_name,
        metric_event_name=payload.metric_event_name or "signup_completed",
        variant_keys=payload.variant_keys or ["control", "treatment"],
        config=config,
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)

    _verify_warehouse()
    flagsmith_info = _ensure_flag_for_experiment(db, exp)
    svc = get_flagsmith_service()
    return ExperimentActionResponse(
        experiment=_experiment_response(db, exp),
        mode=svc.mode,
        mocked=svc.mocked,
        message="Experiment created and Flagsmith multivariate flag configured" + (" (MOCKED)" if svc.mocked else ""),
        flagsmith=flagsmith_info,
    )


@router.get("", response_model=list[ExperimentResponse])
def list_experiments(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> list[ExperimentResponse]:
    ws = _workspace(db, current_user)
    exps = (
        db.query(Experiment)
        .join(LandingPage, Experiment.landing_page_id == LandingPage.id)
        .filter(LandingPage.workspace_id == ws.id)
        .order_by(Experiment.created_at.desc())
        .all()
    )
    return [_experiment_response(db, e) for e in exps]


@router.get("/{experiment_id}", response_model=ExperimentResponse)
def get_experiment(
    experiment_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> ExperimentResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    return _experiment_response(db, exp)


@router.patch("/{experiment_id}", response_model=ExperimentResponse)
def update_experiment(
    experiment_id: UUID,
    payload: ExperimentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExperimentResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(exp, k, v)
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return _experiment_response(db, exp)


@router.delete("/{experiment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_experiment(
    experiment_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> None:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    db.delete(exp)
    db.commit()


def _ensure_flagsmith_experiment(db: Session, exp: Experiment) -> dict:
    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key
    if svc.mode == "real" and not env_key:
        raise HTTPException(status_code=503, detail="FLAGSMITH_ENVIRONMENT_KEY required in real mode")
    _verify_warehouse()
    _ensure_flag_for_experiment(db, exp)
    metric_id = _ensure_metric(db, exp)
    if exp.flagsmith_experiment_id:
        return {"experiment_id": exp.flagsmith_experiment_id, "metric_id": metric_id, "mocked": svc.mocked}

    option_ids = exp.flagsmith_variant_option_ids or {}
    variant_keys = exp.variant_keys or ["control", "treatment"]
    mv_values = []
    pct = 100 // max(len(variant_keys), 1)
    remainder = 100 - pct * len(variant_keys)
    for i, key in enumerate(variant_keys):
        opt_id = option_ids.get(key)
        if opt_id is None:
            continue
        alloc = pct + (remainder if i == len(variant_keys) - 1 else 0)
        mv_values.append({"multivariate_feature_option": int(opt_id), "percentage_allocation": alloc})

    payload = {
        "feature": exp.flagsmith_feature_id,
        "name": exp.name,
        "hypothesis": exp.hypothesis or "",
        "metrics": [{"metric": metric_id, "expected_direction": "increase"}],
        "experiment_rollout": {
            "enabled": False,
            "rollout_percentage": 100,
            "feature_state_value": {"type": "string", "value": variant_keys[0] if variant_keys else "control"},
            "multivariate_feature_state_values": mv_values,
        },
    }
    try:
        created = svc.create_experiment(env_key, payload)
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    exp.flagsmith_experiment_id = int(created.get("id"))
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return {"experiment": created, "metric_id": metric_id, "mocked": svc.mocked}


@router.post("/{experiment_id}/start", response_model=ExperimentActionResponse)
def start_experiment(
    experiment_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> ExperimentActionResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    info = _ensure_flagsmith_experiment(db, exp)
    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key
    try:
        result = svc.start_experiment(env_key, int(exp.flagsmith_experiment_id))
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    exp.status = "running"
    exp.started_at = exp.started_at or datetime.now(timezone.utc)
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return ExperimentActionResponse(
        experiment=_experiment_response(db, exp),
        mode=svc.mode,
        mocked=svc.mocked,
        message="Experiment started" + (" (MOCKED)" if svc.mocked else ""),
        flagsmith={"start": result, **info},
    )


@router.post("/{experiment_id}/pause", response_model=ExperimentActionResponse)
def pause_experiment(
    experiment_id: UUID, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> ExperimentActionResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    if not exp.flagsmith_experiment_id:
        raise HTTPException(status_code=400, detail="Experiment has no Flagsmith experiment ID; start it first")
    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key
    try:
        result = svc.pause_experiment(env_key, int(exp.flagsmith_experiment_id))
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    exp.status = "paused"
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return ExperimentActionResponse(
        experiment=_experiment_response(db, exp),
        mode=svc.mode,
        mocked=svc.mocked,
        message="Experiment paused" + (" (MOCKED)" if svc.mocked else ""),
        flagsmith={"pause": result},
    )


@router.post("/{experiment_id}/rollout", response_model=ExperimentActionResponse)
def rollout_experiment(
    experiment_id: UUID,
    payload: ExperimentRolloutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExperimentActionResponse:
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    if not exp.flagsmith_experiment_id:
        raise HTTPException(status_code=400, detail="Experiment has no Flagsmith experiment ID; start it first")
    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key

    # Winner rollout requires explicit confirmed=true and winner_variant_id, then calls documented POST .../complete/
    if payload.confirmed and payload.winner_variant_id:
        winner_opt = _resolve_winner_option(exp, payload.winner_variant_id)
        try:
            result = svc.complete_experiment(
                env_key,
                int(exp.flagsmith_experiment_id),
                {"rollout_decision": "variant", "rollout_variant": int(winner_opt)},
            )
        except FlagsmithServiceError as exc:
            raise _flagsmith_error(exc) from exc
        exp.status = "completed"
        exp.finished_at = datetime.now(timezone.utc)
        exp.config = {**(exp.config or {}), "winner_variant_id": payload.winner_variant_id, "rollout_percentage": payload.rollout_percentage}
        db.add(exp)
        db.commit()
        db.refresh(exp)
        return ExperimentActionResponse(
            experiment=_experiment_response(db, exp),
            mode=svc.mode,
            mocked=svc.mocked,
            message="Winner rolled out via documented complete endpoint" + (" (MOCKED)" if svc.mocked else ""),
            flagsmith={"complete": result},
        )

    # Non-winner rollout adjustment via documented PATCH .../rollout/
    option_ids = exp.flagsmith_variant_option_ids or {}
    variant_keys = exp.variant_keys or ["control", "treatment"]
    mv_values = []
    if payload.variant_key and payload.variant_key in option_ids:
        # 100% to selected, 0 to others
        for k in variant_keys:
            if k in option_ids:
                mv_values.append({"multivariate_feature_option": int(option_ids[k]), "percentage_allocation": 100 if k == payload.variant_key else 0})
    else:
        pct = 100 // max(len(variant_keys), 1)
        remainder = 100 - pct * len(variant_keys)
        for i, k in enumerate(variant_keys):
            if k in option_ids:
                mv_values.append({"multivariate_feature_option": int(option_ids[k]), "percentage_allocation": pct + (remainder if i == len(variant_keys)-1 else 0)})

    rollout_payload = {
        "enabled": True,
        "rollout_percentage": payload.rollout_percentage,
        "multivariate_feature_state_values": mv_values,
    }
    try:
        result = svc.patch_rollout(env_key, int(exp.flagsmith_experiment_id), rollout_payload)
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc
    exp.config = {**(exp.config or {}), "rollout": rollout_payload}
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return ExperimentActionResponse(
        experiment=_experiment_response(db, exp),
        mode=svc.mode,
        mocked=svc.mocked,
        message="Experiment rollout updated" + (" (MOCKED)" if svc.mocked else ""),
        flagsmith={"rollout": result},
    )


@router.post("/{experiment_id}/finish", response_model=ExperimentActionResponse)
def finish_experiment(
    experiment_id: UUID,
    payload: ExperimentFinishRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ExperimentActionResponse:
    if not payload.confirmed:
        raise HTTPException(status_code=400, detail="confirmed=true is required to finish/roll out a winner")
    if not payload.winner_variant_id:
        raise HTTPException(status_code=400, detail="winner_variant_id is required")
    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    if not exp.flagsmith_experiment_id:
        raise HTTPException(status_code=400, detail="Experiment has no Flagsmith experiment ID")

    winner_opt = _resolve_winner_option(exp, payload.winner_variant_id)

    svc = get_flagsmith_service()
    env_key = settings.flagsmith_environment_key
    try:
        result = svc.complete_experiment(
            env_key,
            int(exp.flagsmith_experiment_id),
            {"rollout_decision": "variant", "rollout_variant": int(winner_opt)},
        )
    except FlagsmithServiceError as exc:
        raise _flagsmith_error(exc) from exc

    exp.status = "completed"
    exp.finished_at = datetime.now(timezone.utc)
    exp.config = {**(exp.config or {}), "winner_variant_id": payload.winner_variant_id}
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return ExperimentActionResponse(
        experiment=_experiment_response(db, exp),
        mode=svc.mode,
        mocked=svc.mocked,
        message="Experiment finished and winner rolled out via documented complete endpoint" + (" (MOCKED)" if svc.mocked else ""),
        flagsmith={"complete": result},
    )


@router.post("/{experiment_id}/simulate", response_model=SimulationResponse)
def simulate_experiment(
    experiment_id: UUID,
    payload: SimulationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SimulationResponse:
    import random

    ws = _workspace(db, current_user)
    exp = _get_experiment(db, ws.id, experiment_id)
    rng = random.Random(payload.seed)
    variant_keys = exp.variant_keys or ["control", "treatment"]
    metric_event = payload.metric_event_name or exp.metric_event_name or "signup_completed"

    generated = 0
    deduped = 0
    for i in range(payload.visitors):
        visitor_key = f"sim-{exp.id}-{payload.seed}-{i}"
        visitor = db.query(Visitor).filter(Visitor.visitor_key == visitor_key).first()
        if not visitor:
            visitor = Visitor(visitor_key=visitor_key)
            db.add(visitor)
            db.flush()

        variant = variant_keys[i % len(variant_keys)]
        # exposure/view event
        events_to_create = [("page_view", 1.0)]
        # conversion based on variant
        rate = payload.conversion_rate_control if variant == variant_keys[0] else payload.conversion_rate_treatment
        if rng.random() < rate:
            events_to_create.append((metric_event, 1.0))

        for event_name, _ in events_to_create:
            idem = f"sim:{exp.id}:{payload.seed}:{visitor_key}:{event_name}"
            exists = db.query(ExperimentEvent).filter(ExperimentEvent.idempotency_key == idem).first()
            if exists:
                deduped += 1
                continue
            db.add(
                ExperimentEvent(
                    experiment_id=exp.id,
                    visitor_id=visitor.id,
                    event_name=event_name,
                    variant_key=variant,
                    idempotency_key=idem,
                    is_simulated=True,
                    event_timestamp=datetime.now(timezone.utc),
                )
            )
            generated += 1
    db.commit()
    return SimulationResponse(experiment_id=exp.id, seed=payload.seed, is_simulated=True, generated_events=generated, deduplicated=deduped, mode="simulated")
