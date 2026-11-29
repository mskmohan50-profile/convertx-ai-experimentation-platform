import { createFlagsmithInstance } from '@flagsmith/flagsmith';
import type { IFlagsmith, IFlagsmithFeature } from '@flagsmith/flagsmith';
import { isMockRequested } from './visitor';

type InitOptions = Parameters<IFlagsmith['init']>[0];

/** PUBLIC client-side environment key. There is deliberately no server token here. */
export function getPublicEnvironmentKey(): string {
  return (import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_KEY || '').trim();
}

export function isFlagsmithMockMode(search?: string): boolean {
  return !getPublicEnvironmentKey() || isMockRequested(search);
}

/** Documented SDK factory for an isolated instance (useful for E2E visitor identities). */
export function createPublicFlagsmithInstance(): IFlagsmith {
  return createFlagsmithInstance();
}

export function flagsmithInitOptions(
  visitorKey: string,
  traits: Record<string, string>,
  handlers: {
    onChange?: InitOptions['onChange'];
    onError?: InitOptions['onError'];
  } = {},
): InitOptions {
  return {
    environmentID: getPublicEnvironmentKey(),
    identity: visitorKey,
    traits,
    // Required for experimentation events (exposure + conversions).
    enableEvents: true,
    ...handlers,
  };
}

/** Prefer the explicit multivariate variant key; fall back to a string flag value. */
export function getVariantKey(feature: IFlagsmithFeature | null | undefined): string | null {
  if (!feature) return null;
  if (typeof feature.variant === 'string' && feature.variant) return feature.variant;
  if (typeof feature.value === 'string' && feature.value) return feature.value;
  return null;
}
