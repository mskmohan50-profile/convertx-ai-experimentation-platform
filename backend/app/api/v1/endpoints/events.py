from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.experiment import Experiment
from app.models.experiment_event import ExperimentEvent
from app.models.visitor import Visitor
from app.schemas.event import EventBatchRequest, EventBatchResponse, EventIngestResult

router = APIRouter()


@router.post("", response_model=EventBatchResponse, status_code=status.HTTP_201_CREATED)
def ingest_events(payload: EventBatchRequest, db: Session = Depends(get_db)) -> EventBatchResponse:
    events = payload.events or []
    if not events:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No events provided")

    results: list[EventIngestResult] = []
    accepted = 0
    deduped = 0

    for ev in events:
        exp = db.get(Experiment, ev.experiment_id)
        if not exp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Experiment {ev.experiment_id} not found")

        # dedupe by unique idempotency_key
        existing = db.query(ExperimentEvent).filter(ExperimentEvent.idempotency_key == ev.idempotency_key).first()
        if existing:
            deduped += 1
            results.append(EventIngestResult(idempotency_key=ev.idempotency_key, status="deduplicated", event_id=existing.id))
            continue

        visitor = db.query(Visitor).filter(Visitor.visitor_key == ev.visitor_key).first()
        if not visitor:
            visitor = Visitor(visitor_key=ev.visitor_key, last_seen_at=datetime.now(timezone.utc))
            db.add(visitor)
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                visitor = db.query(Visitor).filter(Visitor.visitor_key == ev.visitor_key).first()
                if not visitor:
                    raise
        else:
            visitor.last_seen_at = datetime.now(timezone.utc)
            db.add(visitor)

        event = ExperimentEvent(
            experiment_id=ev.experiment_id,
            visitor_id=visitor.id,
            event_name=ev.event_name,
            variant_key=ev.variant_key,
            idempotency_key=ev.idempotency_key,
            is_simulated=bool(ev.is_simulated),
            event_timestamp=ev.event_timestamp or datetime.now(timezone.utc),
        )
        db.add(event)
        try:
            db.commit()
            db.refresh(event)
            accepted += 1
            results.append(EventIngestResult(idempotency_key=ev.idempotency_key, status="created", event_id=event.id))
        except IntegrityError:
            db.rollback()
            # retry lookup - idempotent dedupe
            existing = db.query(ExperimentEvent).filter(ExperimentEvent.idempotency_key == ev.idempotency_key).first()
            if existing:
                deduped += 1
                results.append(EventIngestResult(idempotency_key=ev.idempotency_key, status="deduplicated", event_id=existing.id))
            else:
                raise

    return EventBatchResponse(accepted=accepted, deduplicated=deduped, results=results)
