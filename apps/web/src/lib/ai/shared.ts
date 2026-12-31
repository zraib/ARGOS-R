// ============================================================
// Shared helpers IA C1 (IncidentEvolution + WhatIf + Situational)
// — centralise DUPLICATIONS entre incidentEvolution.ts + incidentWhatif.ts
// — AUCUN CHANGEMENT FONCTIONNEL : mêmes sorties, mêmes paliers
// ============================================================

import type { Toll } from "@/lib/casualties";

// ---------------- Types partagés ----------------
export type RiskLevel = "faible" | "modere" | "eleve" | "critique";

// ---------------- Clamp helpers (zéro NaN / Infini) ----------------
export function safeNum(v: unknown, d = 0): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return d;
  return v;
}
export function clamp01(n: number): number { return Math.max(0, Math.min(1, safeNum(n, 0))); }
export function clamp100(n: number): number { return Math.max(0, Math.min(100, safeNum(n, 0))); }

export function levelOf(score: number): RiskLevel {
  if (score >= 78) return "critique";
  if (score >= 55) return "eleve";
  if (score >= 22) return "modere";
  return "faible";
}

// ---------------- Probabilité (sigmoïde centrée en 45, largeur 22) ----------------
export function probabilityPctOf(score: number): number {
  return Math.round(50 + 50 * Math.tanh((score - 45) / 22));
}

// ---------------- Horizon (minutes avant réalisation) ----------------
export function horizonMinutes(score: number): number {
  if (score >= 80) return 30;
  if (score >= 65) return 90;
  if (score >= 50) return 180;
  if (score >= 30) return 360;
  // <30 : long (formule existante)
  return Math.max(120, Math.round(720 - score * 6));
}

export function formatHorizon(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  const mStr = m < 10 ? `0${m}` : `${m}`;
  return `${h}h${mStr}`;
}

export function roundDuration5(mins: number): number {
  return Math.floor(mins / 5) * 5;
}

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
export type DeltaDirection = "empire" | "stable" | "ameliore";
export function classifyDelta(delta: number): DeltaDirection {
  if (delta >= 0.5) return "empire";
  if (delta <= -0.5) return "ameliore";
  return "stable";
}
