// ============================================================================
// lib/map/vue.ts — la vue de carte affichée, lue sans charger le moteur de carte
//
// Un panneau de simulation pose son point de départ « au centre de la carte » :
// il lui faut ce centre, sans dépendre de MapLibre ni du composant de carte. La
// carte montée publie ici de quoi le lire ; le panneau le demande au clic.
// Le module tient aussi la lecture d'une coordonnée saisie au clavier, et les
// marges d'un cadrage selon le sens de lecture de l'écran.
// ============================================================================

import { MAP_CENTER } from "@/lib/map/style";

export type LngLat = [number, number];

let lireCentre: (() => LngLat) | null = null;

/**
 * La carte montée publie la lecture de son centre. La fonction rendue la
 * retire au démontage — sauf si une autre carte a publié la sienne entre-temps.
 */
export function publishMapCenter(lire: () => LngLat): () => void {
  lireCentre = lire;
  return () => {
    if (lireCentre === lire) lireCentre = null;
  };
}

/** Centre de la vue affichée ; sans carte montée, le centre d'ouverture de la carte. */
export function currentMapCenter(): LngLat {
  return lireCentre ? lireCentre() : MAP_CENTER;
}

/**
 * Lit une coordonnée saisie, en degrés décimaux (point ou virgule) : `null`
 * quand le champ est vide, `NaN` quand la saisie est illisible ou sort des
 * bornes (±90 pour une latitude, ±180 pour une longitude).
 */
export function readCoord(raw: string, max: 90 | 180): number | null {
  const s = raw.trim().replace(",", ".");
  if (s === "") return null;
  const v = Number(s);
  return Number.isFinite(v) && Math.abs(v) <= max ? v : NaN;
}

/** Le point que disent deux champs latitude / longitude, quand ils sont tous deux valides. */
export function readSeed(lat: string, lng: string): LngLat | null {
  const la = readCoord(lat, 90);
  const lo = readCoord(lng, 180);
  return la === null || lo === null || Number.isNaN(la) || Number.isNaN(lo) ? null : [lo, la];
}

/** Une coordonnée telle qu'un champ l'affiche : quatre décimales (une dizaine de mètres). */
export function coordText(v: number): string {
  return v.toFixed(4);
}

/** Marges d'un cadrage, dites selon le sens de lecture : `start` est le côté où s'ouvre le panneau d'outil. */
export interface FrameMargins {
  top: number;
  bottom: number;
  start: number;
  end: number;
}

/**
 * Les marges qu'attend le moteur de carte (gauche / droite). Le panneau d'outil
 * s'ouvre au départ de la lecture : à gauche en français et en anglais, à
 * droite en arabe — la réserve qui le dégage change donc de côté.
 */
export function framePadding(m: FrameMargins, rtl: boolean): { top: number; bottom: number; left: number; right: number } {
  return { top: m.top, bottom: m.bottom, left: rtl ? m.end : m.start, right: rtl ? m.start : m.end };
}

/** Vrai quand l'écran se lit de droite à gauche (sens posé sur la racine du document par le cadre de l'application). */
export function screenIsRtl(): boolean {
  return typeof document !== "undefined" && document.documentElement.dir === "rtl";
}
