// ============================================================================
// lib/map/search.ts — chercher sur la carte
//
// Un champ pour tout : une opération par son nom ou son numéro, une unité, un
// hôpital, un abri, une commune, ou des coordonnées tapées telles quelles. La
// recherche se fait dans ce que le poste a déjà lu : rien ne sort d'IRIS, et un
// compte ne trouve que ce que la carte lui montre.
// ============================================================================

import { plain } from "@/lib/families";
import type { PinSpec } from "@/lib/map/pins";
import type { MarkerKind } from "@/lib/types";

/** Ce que l'on peut trouver : un repère de la carte, ou un simple lieu. */
export interface MapHit {
  key: string;
  label: string;
  sub: string;
  ll: [number, number];
  /** Le repère à choisir ; absent pour un lieu (commune, coordonnées). */
  marker?: { kind: MarkerKind; id: string };
  pin: PinSpec;
  /** Zoom d'arrivée d'un lieu. */
  zoom?: number;
  /** À égalité de correspondance, le plus grand passe devant. */
  weight: number;
}

const split = (q: string): string[] => plain(q).split(/[\s,;·-]+/).filter(Boolean);

/** 0 : ne correspond pas. Le début du nom vaut plus que le début d'un mot, qui vaut plus qu'un morceau. */
function score(words: readonly string[], label: string, rest: string): number {
  const name = plain(label);
  const all = `${name} ${plain(rest)}`;
  let total = 0;
  for (const w of words) {
    if (name.startsWith(w)) total += 4;
    else if (new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[^\p{L}\p{N}]/gu, "\\$&")}`, "u").test(name)) total += 3;
    else if (new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[^\p{L}\p{N}]/gu, "\\$&")}`, "u").test(all)) total += 2;
    else if (w.length > 2 && all.includes(w)) total += 1;
    else return 0;
  }
  return total / words.length;
}

/** Les meilleurs résultats d'abord ; `limit` au plus. */
export function searchHits(query: string, hits: readonly MapHit[], limit = 8): MapHit[] {
  const words = split(query);
  if (words.length === 0) return [];
  return hits
    .map((h) => ({ h, s: score(words, h.label, `${h.sub} ${h.marker?.id ?? ""}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.h.weight - a.h.weight || a.h.label.localeCompare(b.h.label))
    .slice(0, limit)
    .map((x) => x.h);
}

/**
 * Des coordonnées tapées : « 31.63, -7.99 », « 31,63 -7,99 », « 31.63N 7.99W ».
 * La latitude d'abord, comme la carte les écrit ; `null` si ce n'en est pas.
 */
export function readCoords(query: string): [number, number] | null {
  const m = /^\s*([+-]?\d{1,2}(?:[.,]\d+)?)\s*°?\s*([NS])?\s*(?:[,;]\s+|\s+|[,;])\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([EWO])?\s*$/i.exec(query);
  if (!m) return null;
  // Deux entiers nus (« 12 30 ») se cherchent comme un texte, pas comme un point du globe.
  if (!/[.,]\d/.test(m[1]) && !/[.,]\d/.test(m[3]) && !m[2] && !m[4]) return null;
  const num = (v: string) => Number(v.replace(",", "."));
  const lat = num(m[1]) * (m[2]?.toUpperCase() === "S" ? -1 : 1);
  const lng = num(m[3]) * (/[WO]/i.test(m[4] ?? "") ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lng, lat] : null;
}
