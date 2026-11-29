export interface AssignableVariant {
  key: string;
}

/** Deterministic FNV-1a bucket, 0..99. Pure function: safe to import in E2E specs. */
export function assignmentBucket(visitorKey: string, salt = ''): number {
  const input = `${salt}:${visitorKey}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100;
}

/** Even split across the supplied variants. Stable for a given visitor key. */
export function selectVariantByBucket<T extends AssignableVariant>(variants: T[], bucket: number): T | null {
  if (variants.length === 0) return null;
  if (variants.length === 1) return variants[0];
  const width = 100 / variants.length;
  const index = Math.min(variants.length - 1, Math.floor(bucket / width));
  return variants[index];
}

export function selectMockVariant<T extends AssignableVariant>(
  variants: T[],
  visitorKey: string,
  salt = 'convertx-public',
): T | null {
  return selectVariantByBucket(variants, assignmentBucket(visitorKey, salt));
}
