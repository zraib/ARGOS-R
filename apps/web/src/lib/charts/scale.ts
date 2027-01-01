// ============================================================================
// IRIS — échelles des graphiques (pur, sans React)
//
// Ce que partagent les courbes, les nuages de points et les schémas de flux :
// graduations rondes, repères de temps calés sur les heures et les jours du
// poste, tracé d'une ligne qui s'interrompt là où la donnée manque, et
// étiquettes qui s'écartent au lieu de se recouvrir.
// ============================================================================

import { graduations } from "@/lib/graduations";

/** Les graduations d'un axe qui part de zéro, zéro compris, jusqu'à couvrir `max`. */
export function axisTicks(max: number): number[] {
  const ticks = graduations(Math.max(1, max));
  const step = ticks[0] ?? 1;
  const last = ticks[ticks.length - 1] ?? 0;
  return [0, ...ticks, ...(last < max ? [last + step] : [])];
}

/** Les graduations rondes d'un axe qui peut descendre sous zéro (une température), dans les bornes. */
export function rangeTicks(lo: number, hi: number, count = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const ten = 10 ** Math.floor(Math.log10(span / count));
  const step = [1, 2, 5, 10].map((k) => k * ten).find((s) => span / s <= count) ?? 10 * ten;
  const first = Math.ceil(lo / step - 1e-9);
  return Array.from({ length: Math.floor(hi / step + 1e-9) - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)));
}

/** Le bas d'un axe de nuage de points : il ne part pas forcément de zéro, il laisse une marge sous la plus petite valeur. */
export function axisFloor(values: readonly number[], step = 20): number {
  return values.length === 0 ? 0 : Math.max(0, Math.floor((Math.min(...values) - step / 4) / step) * step);
}

/** Regroupe des repères trop proches pour être distingués à l'écran : un groupe commence au premier, et prend tout ce qui tombe à moins de `gap` pixels du précédent. */
export function groupClose<T>(items: readonly T[], at: (item: T) => number, gap: number): T[][] {
  const groups: T[][] = [];
  for (const item of [...items].sort((a, b) => at(a) - at(b))) {
    const cur = groups[groups.length - 1];
    if (cur && at(item) - at(cur[cur.length - 1]) < gap) cur.push(item);
    else groups.push([item]);
  }
  return groups;
}

const HOUR = 3_600_000;
const STEPS = [1, 2, 3, 6, 12, 24, 48, 72, 168];

/**
 * Repères d'un axe de temps, calés sur des heures rondes du poste : toutes
 * les 6 heures sur un jour, un par jour sur une semaine. `day` dit qu'un
 * repère tombe à minuit : il s'écrit en date, les autres en heure.
 */
export function timeTicks(from: number, to: number, max: number): { t: number; day: boolean }[] {
  const span = (to - from) / HOUR;
  if (!(span > 0) || max < 1) return [];
  const step = STEPS.find((s) => span / s <= max) ?? 336;
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const out: { t: number; day: boolean }[] = [];
  // En jours et heures du calendrier, pas en millisecondes : un changement d'heure ne décale pas les repères.
  for (let i = 0; i < 2000; i++) {
    const d = new Date(start);
    d.setHours(d.getHours() + i * step);
    const t = d.getTime();
    if (t > to) break;
    if (t >= from) out.push({ t, day: d.getHours() === 0 });
  }
  return out;
}

/** Les premiers du mois, pour un axe de plus de deux mois : un mois sur un, deux, trois… selon la place. */
export function monthTicks(from: number, to: number, max: number): number[] {
  const start = new Date(from);
  const firsts: number[] = [];
  for (let i = 0; i < 240; i++) {
    const t = new Date(start.getFullYear(), start.getMonth() + i, 1).getTime();
    if (t > to) break;
    if (t >= from) firsts.push(t);
  }
  const step = Math.max(1, Math.ceil(firsts.length / Math.max(1, max)));
  return firsts.filter((_, i) => i % step === 0);
}

/** L'indice du point le plus proche d'un instant (`-1` si la suite est vide). Les points sont dans l'ordre. */
export function nearestIndex(times: readonly number[], t: number): number {
  let best = -1;
  let gap = Infinity;
  for (let i = 0; i < times.length; i++) {
    const g = Math.abs(times[i] - t);
    if (g > gap) break;
    best = i;
    gap = g;
  }
  return best;
}

export interface Pt {
  x: number;
  y: number;
}

/** Un tracé SVG ; un point absent coupe la ligne au lieu de la tirer à zéro. */
export function linePath(points: readonly (Pt | null)[]): string {
  let pen = false;
  let d = "";
  for (const p of points) {
    if (!p) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Écarte des étiquettes posées à ces hauteurs d'au moins `gap`, en restant entre `lo` et `hi`. */
export function spreadLabels(ys: readonly number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let floor = lo;
  for (const o of order) {
    o.y = Math.max(o.y, floor);
    floor = o.y + gap;
  }
  let ceil = hi;
  for (const o of [...order].reverse()) {
    o.y = Math.min(o.y, ceil);
    ceil = o.y - gap;
  }
  const out = [...ys];
  for (const o of order) out[o.i] = o.y;
  return out;
}
