// ============================================================================
// lib/map/canvas/quakes.ts — séismes (bandeau, popup, style des points)
// Fonctions PURES extraites de MapCanvas.tsx : aucun état React, aucune
// référence à la carte vivante. Testables seules (vitest).
// ============================================================================

import type { DataDrivenPropertyValueSpecification } from "maplibre-gl";
import { formatDateTime } from "@/lib/i18n/format";
import { QUAKE_CLASS_COLOR } from "@/lib/map/palette";
import type { Lang } from "@/lib/types";

/** Heure locale compacte pour le bandeau séisme, dans la langue de l'écran. */
export function qLocalTime(iso: string, lang: Lang): string {
  return formatDateTime(iso, lang);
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
export const QUAKE_COLOR: DataDrivenPropertyValueSpecification<string> =
  ["step", ["get", "mag"], QUAKE_CLASS_COLOR.minor, 3, QUAKE_CLASS_COLOR.light, 4, QUAKE_CLASS_COLOR.moderate, 5, QUAKE_CLASS_COLOR.strong];

/** Rayons par magnitude, en px, à l'échelle du pays et au-delà. */
const HALO_R: DataDrivenPropertyValueSpecification<number> = ["interpolate", ["linear"], ["get", "mag"], 3, 12, 5, 30, 7, 52];
const DOT_R: DataDrivenPropertyValueSpecification<number> = ["interpolate", ["linear"], ["get", "mag"], 2, 5, 5, 13, 7, 22];

/**
 * Réduction des rayons vue de l'espace : au zoom 2, le Maroc fait quelques
 * dizaines de pixels — à pleine taille, les anneaux d'une même réplique s'y
 * fondaient en une tache orange plus large que le pays. Pleine taille dès le
 * zoom 5.
 */
export const QUAKE_FAR_ZOOM = 2;
export const QUAKE_NEAR_ZOOM = 5;
export const QUAKE_FAR_SCALE = 0.4;

/**
 * Un rayon par magnitude, multiplié par `k` et réduit vue de l'espace. Le zoom
 * doit commander l'expression de premier niveau (règle MapLibre) : la
 * magnitude est donc interpolée DANS chaque palier de zoom.
 */
export function quakeRadius(base: DataDrivenPropertyValueSpecification<number>, k = 1): DataDrivenPropertyValueSpecification<number> {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    QUAKE_FAR_ZOOM,
    ["*", k * QUAKE_FAR_SCALE, base],
    QUAKE_NEAR_ZOOM,
    ["*", k, base],
  ] as DataDrivenPropertyValueSpecification<number>;
}

export const QUAKE_HALO_R = quakeRadius(HALO_R);
export const QUAKE_DOT_R = quakeRadius(DOT_R);
/** Le halo pulsé : `k` grandit de 1 à 2,6 au fil de la pulsation. */
export function quakePulseRadius(k: number): DataDrivenPropertyValueSpecification<number> {
  return quakeRadius(HALO_R, k);
}
