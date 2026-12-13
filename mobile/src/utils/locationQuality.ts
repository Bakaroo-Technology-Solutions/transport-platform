/** Shared rules for native GPS samples and server snapshots. */
export const LOCATION_STALE_MS = 120_000;
export const LOCATION_FUTURE_TOLERANCE_MS = 30_000;

export function validCoordinates(latitude: unknown, longitude: unknown): boolean {
  return typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export function locationAge(timestamp: unknown, now = Date.now()): number | null {
  const captured = typeof timestamp === 'number' ? timestamp
    : typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  return Number.isFinite(captured) && captured > 0 && captured <= now + LOCATION_FUTURE_TOLERANCE_MS
    ? Math.max(0, now - captured) : null;
}
