// ============================================================================
// IRIS — calculs communs du scénario « Et si » : bornes, paliers, distances
// ============================================================================

import type { Toll } from "@/lib/casualties";

// ---------------- Clamp helpers (zéro NaN / Infini) ----------------
export function safeNum(v: unknown, d = 0): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return d;
  return v;
}
export function clamp01(n: number): number { return Math.max(0, Math.min(1, safeNum(n, 0))); }
export function clamp100(n: number): number { return Math.max(0, Math.min(100, safeNum(n, 0))); }

// ---------------- Bilan humain (poids d'une victime selon sa nature) ----------------
/** Équivalents-victimes : un décès pèse 10, un blessé, infecté ou contaminé 3, un disparu 2. */
export function casualtyEquivalents(t: Toll): number {
  return t.dead * 10 + (t.injured + t.infected + t.contaminated) * 3 + t.missing * 2;
}

// ---------------- Distance haversine km ----------------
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

// ---------------- Classification Δ What If (convention harmonisée) ----------------
type DeltaDirection = "empire" | "stable" | "ameliore";
export function classifyDelta(delta: number): DeltaDirection {
  if (delta >= 0.5) return "empire";
  if (delta <= -0.5) return "ameliore";
  return "stable";
}
