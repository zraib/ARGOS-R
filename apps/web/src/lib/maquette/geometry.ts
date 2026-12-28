// Outils du plan de site : hasard reproductible, rangées, rectangles tournés.

import type { Rect } from "./types";
import { SITE_NORMS } from "./norms";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Suite pseudo-aléatoire tirée d'un texte (l'identifiant de l'abri) : la même
 * fiche redonne toujours la même maquette, au pixel près.
 */
export function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un point du repère local d'un rectangle, ramené dans celui du site. */
export function toSite(r: Rect, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(r.rot ?? 0);
  const s = Math.sin(r.rot ?? 0);
  return { x: r.x + lx * c + lz * s, z: r.z - lx * s + lz * c };
}

/** Largeur et profondeur d'un rectangle tourné, dans le repère du site. */
export function extent(r: Rect): { w: number; d: number } {
  const c = Math.abs(Math.cos(r.rot ?? 0));
  const s = Math.abs(Math.sin(r.rot ?? 0));
  return { w: r.w * c + r.d * s, d: r.w * s + r.d * c };
}

export interface Bounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export function boundsOf(rects: readonly Rect[]): Bounds {
  const b: Bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const r of rects) {
    const e = extent(r);
    b.x0 = Math.min(b.x0, r.x - e.w / 2);
    b.x1 = Math.max(b.x1, r.x + e.w / 2);
    b.z0 = Math.min(b.z0, r.z - e.d / 2);
    b.z1 = Math.max(b.z1, r.z + e.d / 2);
  }
  return Number.isFinite(b.x0) ? b : { x0: 0, x1: 0, z0: 0, z1: 0 };
}

/**
 * Les centres de `n` bandes de largeur `size` séparées de `gap`, en partant de
 * 0, et la longueur totale. Tous les 300 m, l'espace devient un coupe-feu de 30 m.
 */
export function bands(n: number, size: number, gap: number): { centres: number[]; length: number } {
  const centres: number[] = [];
  let at = 0;
  let since = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const breaks = since + gap + size > SITE_NORMS.firebreakEveryM;
      at += breaks ? Math.max(gap, SITE_NORMS.firebreakM) : gap;
      since = breaks ? 0 : since + gap;
    }
    centres.push(at + size / 2);
    at += size;
    since += size;
  }
  return { centres, length: at };
}

/** « A », « B »… « Z », « AA » : le repère d'un îlot. */
export function letters(i: number): string {
  let out = "";
  for (let v = i + 1; v > 0; v = Math.floor((v - 1) / 26)) out = String.fromCharCode(65 + ((v - 1) % 26)) + out;
  return out;
}

export const two = (n: number) => String(n).padStart(2, "0");

/** Partage `total` en `parts` entiers aussi égaux que possible, les plus grands d'abord. */
export function split(total: number, parts: number): number[] {
  const base = Math.floor(total / parts);
  const extra = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Longueur d'un lit : 1,95 m, ou une natte plus courte quand deux rangs se partagent une petite tente. */
export const bedLength = (w: number) => (w >= 3 ? Math.min(1.95, (w - 0.5) / 2) : 1.95);

/**
 * Où poser `n` lits dans une pièce de `w` × `d`, porte sur le côté +z : des
 * colonnes de lits en travers, tête aux parois, séparées par des allées. Rend
 * moins de lits que demandé si la pièce n'en tient pas davantage.
 */
export function bedLayout(w: number, d: number, n: number): { x: number; z: number; head: 1 | -1 }[] {
  if (n <= 0) return [];
  const LEN = bedLength(w);
  const columns = w < 3 ? 1 : w < 6.8 ? 2 : Math.max(2, Math.floor((w + 1.1) / (2 * LEN + 1.1)) * 2);
  const perColumn = Math.max(1, Math.floor((d - 0.3) / 0.86));
  const need = Math.min(perColumn, Math.ceil(n / columns));
  const pitch = Math.min(1.45, (d - 0.3) / need);
  const xs: { x: number; head: 1 | -1 }[] = [];
  if (columns === 1) xs.push({ x: 0, head: -1 });
  else {
    // Les colonnes vont par paires dos à dos, sauf les deux qui longent les parois.
    const edge = w / 2 - 0.1 - LEN / 2;
    const step = columns === 2 ? 0 : (2 * edge) / (columns - 1);
    for (let c = 0; c < columns; c++) xs.push({ x: columns === 2 ? (c === 0 ? -edge : edge) : -edge + c * step, head: c % 2 === 0 ? -1 : 1 });
  }
  const out: { x: number; z: number; head: 1 | -1 }[] = [];
  for (let r = 0; r < need; r++) {
    for (const c of xs) {
      if (out.length >= n) return out;
      // Le premier rang est au fond : la porte reste dégagée.
      out.push({ x: c.x, z: -d / 2 + 0.15 + pitch * (r + 0.5), head: c.head });
    }
  }
  return out;
}

/**
 * Les lits d'une cellule, dans son repère local : `turn` oriente chaque lit
 * (0 : couché en travers, est-ouest ; PI/2 : dans la profondeur). Sous la
 * toile, les rangs suivent la profondeur ; dans une salle ou un box, les têtes
 * vont contre les deux grands murs.
 */
export function placeBeds(p: { kind: "tent" | "room" | "bay"; w: number; d: number; beds: number }): { x: number; z: number; turn: number; length: number }[] {
  if (p.kind === "tent") {
    const length = bedLength(p.w);
    return bedLayout(p.w, p.d, p.beds).map((b) => ({ x: b.x, z: b.z, turn: b.head === -1 ? 0 : Math.PI, length }));
  }
  const length = bedLength(p.d);
  return bedLayout(p.d, p.w, p.beds).map((b) => ({ x: b.z, z: b.x, turn: b.head === -1 ? -Math.PI / 2 : Math.PI / 2, length }));
}
