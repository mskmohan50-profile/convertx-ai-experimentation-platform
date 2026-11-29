const VISITOR_STORAGE_KEY = 'convertx.visitor_id';
const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function newGuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback for older browsers; still an unguessable 122-bit identifier.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Persistent anonymous GUID. Identities must not be incrementing integers
 * (Flagsmith docs recommend unguessable GUIDs).
 */
export function getVisitorId(override?: string | null): string {
  if (override && override.trim()) return override.trim();
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && GUID_PATTERN.test(existing)) return existing;
    const created = newGuid();
    localStorage.setItem(VISITOR_STORAGE_KEY, created);
    return created;
  } catch {
    return newGuid();
  }
}

export function isMockRequested(search?: string): boolean {
  const query = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  return new URLSearchParams(query).get('mock') === '1';
}
