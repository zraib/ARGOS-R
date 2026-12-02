// ============================================================================
// lib/map/canvas/quakes.ts — séismes (bandeau, popup, style des points)
// Fonctions PURES extraites de MapCanvas.tsx : aucun état React, aucune
// référence à la carte vivante. Testables seules (vitest).
// ============================================================================

import maplibregl from "maplibre-gl";
import { QUAKE_CLASS_COLOR } from "@/lib/map/palette";

/** Heure locale compacte pour le bandeau séisme. */
export function qLocalTime(iso: string, lang: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const locale = lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR";
  return d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}

/** Échappe le texte externe (EMSC) avant injection HTML dans la popup. */
export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] ?? c));
}

/**
 * Couleur hex du bandeau selon la magnitude — les MÊMES classes que le point
 * sur la carte, pour que la pastille du bandeau et le marqueur se répondent.
 */
export function qMagHex(m: number): { bg: string; fg: string } {
  if (m >= 5) return { bg: QUAKE_CLASS_COLOR.strong, fg: "#ffffff" };
  if (m >= 4) return { bg: QUAKE_CLASS_COLOR.moderate, fg: "#2b1d03" };
  if (m >= 3) return { bg: QUAKE_CLASS_COLOR.light, fg: "#3a2f0a" };
  return { bg: QUAKE_CLASS_COLOR.minor, fg: "#1f2937" };
}

// Style de la couche sismique (partagé setupStyle / animation de pulsation).
export const QUAKE_COLOR: maplibregl.DataDrivenPropertyValueSpecification<string> =
  ["step", ["get", "mag"], QUAKE_CLASS_COLOR.minor, 3, QUAKE_CLASS_COLOR.light, 4, QUAKE_CLASS_COLOR.moderate, 5, QUAKE_CLASS_COLOR.strong];
export const QUAKE_HALO_R: maplibregl.DataDrivenPropertyValueSpecification<number> =
  ["interpolate", ["linear"], ["get", "mag"], 3, 12, 5, 30, 7, 52];
export const QUAKE_DOT_R: maplibregl.DataDrivenPropertyValueSpecification<number> =
  ["interpolate", ["linear"], ["get", "mag"], 2, 5, 5, 13, 7, 22];
