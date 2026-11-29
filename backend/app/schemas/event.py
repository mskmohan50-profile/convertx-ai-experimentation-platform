from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class EventIn(BaseModel):
    experiment_id: UUID
    visitor_key: str = Field(min_length=1, max_length=255)
    event_name: str = Field(min_length=1, max_length=255)
    idempotency_key: str = Field(min_length=1, max_length=255)
    variant_key: str | None = Field(default=None, max_length=100)
    is_simulated: bool = False
    event_timestamp: datetime | None = None
    metadata: dict[str, Any] | None = None


class EventBatchRequest(BaseModel):
    events: list[EventIn] | None = None
    # allow single-event body as well
    experiment_id: UUID | None = None
    visitor_key: str | None = None
    event_name: str | None = None
    idempotency_key: str | None = None
    variant_key: str | None = None
    is_simulated: bool = False
    event_timestamp: datetime | None = None
    metadata: dict[str, Any] | None = None

    @model_validator(mode="after")
    def normalize(self):
        if self.events is None:
            if not all([self.experiment_id, self.visitor_key, self.event_name, self.idempotency_key]):
                raise ValueError("Provide either events[] or a single event with experiment_id, visitor_key, event_name, idempotency_key")
            self.events = [
                EventIn(
                    experiment_id=self.experiment_id,
                    visitor_key=self.visitor_key,
                    event_name=self.event_name,
                    idempotency_key=self.idempotency_key,
                    variant_key=self.variant_key,
                    is_simulated=self.is_simulated,
                    event_timestamp=self.event_timestamp,
                    metadata=self.metadata,
                )
            ]
        return self


class EventIngestResult(BaseModel):
    idempotency_key: str
    status: str  # created | deduplicated
    event_id: UUID | None = None


class EventBatchResponse(BaseModel):
    accepted: int
    deduplicated: int
    results: list[EventIngestResult]
