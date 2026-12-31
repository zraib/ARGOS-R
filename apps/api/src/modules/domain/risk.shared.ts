// ============================================================================
// ARGOS — ce que le moteur de risques et la prévision de situation partagent :
// des bornes sûres (ni NaN ni infini) et une distance. Module pur, sans import.
// ============================================================================

// --- Clamp helpers (zéro NaN / Infini) ---
export function safeNum(v: unknown, d = 0): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return d;
  return v;
}
export function clamp01(n: number): number { return Math.max(0, Math.min(1, safeNum(n, 0))); }
export function clamp100(n: number): number { return Math.max(0, Math.min(100, safeNum(n, 0))); }

// --- Distance haversine km ---
export function haversineKm(a: [number, number], b: [number, number] | null | undefined): number {
  if (!b) return 0;
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
