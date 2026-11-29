import type { ID } from '@/types';
import { apiPost } from './api';

export const EXPERIMENT_EVENTS = [
  'page_view',
  'cta_clicked',
  'signup_started',
  'signup_completed',
  'pricing_clicked',
] as const;

export type ExperimentEventName = (typeof EXPERIMENT_EVENTS)[number];

export interface ExperimentEventPayload {
  experiment_id: ID;
  visitor_key: string;
  event_name: ExperimentEventName;
  variant_key: string;
  idempotency_key: string;
  metadata?: Record<string, unknown>;
}

function randomSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Stable for page_view (survives reloads); unique per deliberate user action.
 * The backend enforces uniqueness on (experiment, visitor, event, idempotency_key).
 */
export function createIdempotencyKey(
  visitorKey: string,
  eventName: ExperimentEventName,
  variantKey: string,
  options: { stable?: boolean; scope?: string } = {},
): string {
  const scope = options.scope ?? variantKey;
  const stablePart = `${visitorKey}:${eventName}:${scope}`;
  return options.stable ? `sv:${stablePart}` : `ev:${stablePart}:${randomSuffix()}`;
}

export async function postExperimentEvent(payload: ExperimentEventPayload): Promise<void> {
  await apiPost('/events', payload);
}

/** Fire-and-forget: a failed Postgres write must not break the visitor experience. */
export function postExperimentEventQuietly(payload: ExperimentEventPayload): void {
  void postExperimentEvent(payload).catch(() => undefined);
}
