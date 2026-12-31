// ============================================================================
// IRIS — composer le plan d'un abri : les gestes (ADR 0054)
//
// Chaque geste prend un plan et en rend un autre, sans toucher au premier :
// l'historique est une pile de plans, annuler est un retour en arrière. Rien
// ici ne connaît la souris, le doigt ni le clavier : ils disent tous « déplace
// de tant de mètres ».
// ============================================================================

import { gapBetween } from "./layout";
import { LAYOUT_LIMITS, PART_PARAMS, boxOf, cachedPartPlan, newPart, param, partRect, partSolids, standardBeds, type Box, type LayoutDraft, type PartParam, type PartType, type ShelterPart } from "./parts";

const round1 = (v: number) => Math.round(v * 10) / 10 || 0;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// --- historique -----------------------------------------------------------------------

export interface History<T> {
  past: readonly T[];
  now: T;
  future: readonly T[];
}
const DEPTH = 100;
export const historyOf = <T>(now: T): History<T> => ({ past: [], now, future: [] });
export const commit = <T>(h: History<T>, next: T): History<T> => (next === h.now ? h : { past: [...h.past, h.now].slice(-DEPTH), now: next, future: [] });
export const undo = <T>(h: History<T>): History<T> => (h.past.length === 0 ? h : { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] });
export const redo = <T>(h: History<T>): History<T> => (h.future.length === 0 ? h : { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) });

// --- gestes ---------------------------------------------------------------------------

const only = (ids: ReadonlySet<string>, layout: LayoutDraft, change: (p: ShelterPart) => ShelterPart): LayoutDraft => ({ ...layout, parts: layout.parts.map((p) => (ids.has(p.id) ? change(p) : p)) });

/** Un repère qui n'est pas encore pris. */
export function nextId(parts: readonly ShelterPart[]): string {
  let n = 0;
  for (const p of parts) n = Math.max(n, Number(/^p(\d+)$/.exec(p.id)?.[1] ?? 0));
  return `p${n + 1}`;
}

/** L'emprise de plusieurs composants. */
export function boxOfParts(parts: readonly ShelterPart[]): Box | null {
  if (parts.length === 0) return null;
  const b = parts.map((p) => boxOf(partRect(p)));
  return { x0: Math.min(...b.map((v) => v.x0)), x1: Math.max(...b.map((v) => v.x1)), z0: Math.min(...b.map((v) => v.z0)), z1: Math.max(...b.map((v) => v.z1)) };
}

/** Un déplacement ramené à ce que le terrain permet : aucun centre ne sort. */
export function boundedMove(layout: LayoutDraft, ids: ReadonlySet<string>, dx: number, dz: number): { dx: number; dz: number } {
  const moving = layout.parts.filter((p) => ids.has(p.id));
  if (moving.length === 0) return { dx: 0, dz: 0 };
  const xs = moving.map((p) => p.x);
  const zs = moving.map((p) => p.z);
  return {
    dx: clamp(dx, Math.min(0, -layout.w / 2 - Math.min(...xs)), Math.max(0, layout.w / 2 - Math.max(...xs))),
    dz: clamp(dz, Math.min(0, -layout.d / 2 - Math.min(...zs)), Math.max(0, layout.d / 2 - Math.max(...zs))),
  };
}

export function moveParts(layout: LayoutDraft, ids: ReadonlySet<string>, dx: number, dz: number): LayoutDraft {
  const by = boundedMove(layout, ids, dx, dz);
  if (by.dx === 0 && by.dz === 0) return layout;
  return only(ids, layout, (p) => ({ ...p, x: round1(p.x + by.dx), z: round1(p.z + by.dz) }));
}

/** Tourne la sélection autour de son centre, par pas de 15 degrés. */
export function rotateParts(layout: LayoutDraft, ids: ReadonlySet<string>, degrees: number): LayoutDraft {
  const chosen = layout.parts.filter((p) => ids.has(p.id));
  const turn = Math.round(degrees / 15) * 15;
  if (chosen.length === 0 || turn % 360 === 0) return layout;
  const cx = chosen.reduce((s, p) => s + p.x, 0) / chosen.length;
  const cz = chosen.reduce((s, p) => s + p.z, 0) / chosen.length;
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return only(ids, layout, (p) => ({
    ...p,
    rot: (((p.rot + turn) % 360) + 360) % 360,
    x: round1(clamp(cx + (p.x - cx) * c + (p.z - cz) * s, -layout.w / 2, layout.w / 2)),
    z: round1(clamp(cz - (p.x - cx) * s + (p.z - cz) * c, -layout.d / 2, layout.d / 2)),
  }));
}

export const removeParts = (layout: LayoutDraft, ids: ReadonlySet<string>): LayoutDraft =>
  layout.parts.some((p) => ids.has(p.id)) ? { ...layout, parts: layout.parts.filter((p) => !ids.has(p.id)) } : layout;

/**
 * Change un réglage. Un bâtiment qui tenait ses places au repère les garde au
 * repère quand on lui ajoute une salle ; un nombre saisi à la main reste.
 */
export function setPartParam(layout: LayoutDraft, id: string, key: PartParam, value: number): LayoutDraft {
  return only(new Set([id]), layout, (p) => {
    const bounds = PART_PARAMS[p.type][key];
    if (!bounds) return p;
    const next: ShelterPart = { ...p, [key]: clamp(value, bounds[0], bounds[1]) };
    if ((key === "rooms" || key === "levels") && param(p, "beds") === standardBeds(p)) next.beds = Math.min(standardBeds(next), PART_PARAMS[p.type].beds?.[1] ?? Infinity);
    // Un point d'eau garde au moins un réservoir ou un robinet.
    if (p.type === "water" && !param(next, "tanks") && !param(next, "taps")) return p;
    return next;
  });
}

/** Ce qui s'allonge quand on tire un bout du composant. */
export const STRETCH: Partial<Record<PartType, PartParam>> = { road: "w", tents: "count", wing: "rooms", dorm: "rooms", toilets: "count", parking: "count" };

/** Tire le bout `side` (1 : la droite du composant) jusqu'à `length` mètres de l'autre, qui ne bouge pas. */
export function stretchPart(layout: LayoutDraft, id: string, side: 1 | -1, length: number): LayoutDraft {
  const part = layout.parts.find((p) => p.id === id);
  const key = part && STRETCH[part.type];
  if (!part || !key) return layout;
  const [min, max] = PART_PARAMS[part.type][key] as readonly [number, number, number];
  let next = layout;
  if (part.type === "road") next = setPartParam(layout, id, key, Math.round(length * 2) / 2);
  else {
    // La plus petite valeur dont la longueur approche le mieux celle qu'on demande.
    let best = param(part, key);
    let off = Infinity;
    for (let v = min; v <= max; v++) {
      const d = Math.abs(cachedPartPlan({ ...part, [key]: v }).w - length);
      if (d < off - 0.01) [best, off] = [v, d];
    }
    next = setPartParam(layout, id, key, best);
  }
  const grown = next.parts.find((p) => p.id === id) as ShelterPart;
  const by = ((cachedPartPlan(grown).w - cachedPartPlan(part).w) / 2) * side;
  if (by === 0) return layout;
  const a = (part.rot * Math.PI) / 180;
  return only(new Set([id]), next, (p) => ({ ...p, x: round1(clamp(p.x + Math.cos(a) * by, -layout.w / 2, layout.w / 2)), z: round1(clamp(p.z - Math.sin(a) * by, -layout.d / 2, layout.d / 2)) }));
}

/** Le terrain et le portail ; les composants dont le centre sortirait suivent la clôture. */
export function resizeSite(layout: LayoutDraft, patch: Partial<Pick<LayoutDraft, "w" | "d" | "gateX">>): LayoutDraft {
  const w = clamp(patch.w ?? layout.w, LAYOUT_LIMITS.siteMin, LAYOUT_LIMITS.siteMax);
  const d = clamp(patch.d ?? layout.d, LAYOUT_LIMITS.siteMin, LAYOUT_LIMITS.siteMax);
  const gateX = round1(clamp(patch.gateX ?? layout.gateX, 3 - w / 2, w / 2 - 3));
  return { w, d, gateX, parts: layout.parts.map((p) => (Math.abs(p.x) <= w / 2 && Math.abs(p.z) <= d / 2 ? p : { ...p, x: round1(clamp(p.x, -w / 2, w / 2)), z: round1(clamp(p.z, -d / 2, d / 2)) })) };
}

/** Le terrain au plus juste autour de ce qui est posé, avec `margin` mètres d'air ; tout est recentré. */
export function fitSite(layout: LayoutDraft, margin = 5): LayoutDraft {
  const b = boxOfParts(layout.parts.filter((p) => p.type !== "road"));
  if (!b) return layout;
  const w = clamp(Math.ceil(b.x1 - b.x0 + 2 * margin), LAYOUT_LIMITS.siteMin, LAYOUT_LIMITS.siteMax);
  const d = clamp(Math.ceil(b.z1 - b.z0 + 2 * margin), LAYOUT_LIMITS.siteMin, LAYOUT_LIMITS.siteMax);
  const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const parts = layout.parts.map((p) => {
    const at = { ...p, x: round1(p.x - cx), z: round1(p.z - cz) };
    if (p.type !== "road") return at;
    // Une voie se coupe à la clôture : seuls ses quarts de tour se raccourcissent sans se déplacer de travers.
    const r = boxOf(partRect(at));
    const cut = { x0: Math.max(r.x0, -w / 2), x1: Math.min(r.x1, w / 2), z0: Math.max(r.z0, -d / 2), z1: Math.min(r.z1, d / 2) };
    if (p.rot % 90 !== 0 || cut.x1 - cut.x0 < 1 || cut.z1 - cut.z0 < 1) return { ...at, x: round1(clamp(at.x, -w / 2, w / 2)), z: round1(clamp(at.z, -d / 2, d / 2)) };
    const [long, wide] = p.rot % 180 === 0 ? [cut.x1 - cut.x0, cut.z1 - cut.z0] : [cut.z1 - cut.z0, cut.x1 - cut.x0];
    return { ...at, x: round1((cut.x0 + cut.x1) / 2), z: round1((cut.z0 + cut.z1) / 2), w: Math.max(2, round1(long)), d: round1(wide) };
  });
  return resizeSite({ ...layout, w, d, parts }, { gateX: layout.gateX - cx });
}

// --- poser ----------------------------------------------------------------------------

/** Rien de solide à moins de `air` mètres, et tout le composant dans le terrain. */
function isFree(layout: LayoutDraft, part: ShelterPart, taken: { box: Box; solids: ReturnType<typeof partSolids> }[], air: number): boolean {
  const mine = partSolids(part);
  const box = boxOf(partRect(part));
  if (box.x0 < -layout.w / 2 || box.x1 > layout.w / 2 || box.z0 < -layout.d / 2 || box.z1 > layout.d / 2) return false;
  return !taken.some((t) => box.x0 - air < t.box.x1 && t.box.x0 - air < box.x1 && box.z0 - air < t.box.z1 && t.box.z0 - air < box.z1 && mine.some((a) => t.solids.some((b) => gapBetween(a, b) < air)));
}

/** La place libre la plus proche de `near`, en cercles de deux mètres ; `null` si le terrain est plein. Un arbre ne retient pas la place : il la cède. */
export function freeSpot(layout: LayoutDraft, part: ShelterPart, near: { x: number; z: number }): { x: number; z: number } | null {
  const taken = layout.parts.filter((p) => p.id !== part.id && (p.type !== "tree" || part.type === "tree")).map((p) => ({ box: boxOf(partRect(p)), solids: partSolids(p) })).filter((t) => t.solids.length > 0);
  const reach = Math.hypot(layout.w, layout.d);
  const start = { x: Math.round(clamp(near.x, -layout.w / 2, layout.w / 2)), z: Math.round(clamp(near.z, -layout.d / 2, layout.d / 2)) };
  for (let r = 0; r <= reach; r += 2) {
    const steps = r === 0 ? 1 : Math.max(8, Math.round((2 * Math.PI * r) / 3));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const at = { x: Math.round(start.x + Math.cos(a) * r), z: Math.round(start.z + Math.sin(a) * r) };
      if (isFree(layout, { ...part, ...at }, taken, 2)) return at;
    }
  }
  return null;
}

/** Le terrain, `by` mètres plus large à l'est. L'origine est au centre : tout ce qui est posé recule de la moitié. */
function widen(layout: LayoutDraft, by: number): LayoutDraft {
  const w = Math.min(LAYOUT_LIMITS.siteMax, layout.w + by);
  const back = (w - layout.w) / 2;
  return { ...layout, w, gateX: round1(layout.gateX - back), parts: layout.parts.map((p) => ({ ...p, x: round1(p.x - back) })) };
}

/** Les arbres sur lesquels on vient de poser `ids` cèdent la place. */
export function clearTrees(layout: LayoutDraft, ids: ReadonlySet<string>): LayoutDraft {
  const solids = layout.parts.filter((p) => ids.has(p.id) && p.type !== "tree").flatMap(partSolids);
  const parts = layout.parts.filter((p) => p.type !== "tree" || ids.has(p.id) || !partSolids(p).some((a) => solids.some((b) => gapBetween(a, b) <= 0)));
  return parts.length === layout.parts.length ? layout : { ...layout, parts };
}

/** Ajoute un composant à l'endroit dit, ou à la place libre la plus proche ; sur un terrain plein, le terrain s'élargit. */
export function addPart(layout: LayoutDraft, type: PartType, at: { x: number; z: number }, find: boolean): { layout: LayoutDraft; id: string } | null {
  if (layout.parts.length >= LAYOUT_LIMITS.parts || (type === "pitch" && layout.parts.some((p) => p.type === "pitch"))) return null;
  const part = newPart(type, nextId(layout.parts));
  let site = layout;
  let spot: { x: number; z: number } | null = at;
  if (find) {
    spot = freeSpot(site, part, at);
    if (!spot) {
      site = widen(layout, Math.ceil(partRect(part).w) + 6);
      spot = freeSpot(site, part, { x: site.w / 2 - partRect(part).w / 2 - 3, z: at.z }) ?? at;
    }
  }
  const placed = { ...part, x: round1(clamp(spot.x, -site.w / 2, site.w / 2)), z: round1(clamp(spot.z, -site.d / 2, site.d / 2)) };
  return { layout: { ...site, parts: [...site.parts, placed] }, id: part.id };
}

/** Copie la sélection à côté d'elle-même. */
export function duplicateParts(layout: LayoutDraft, ids: ReadonlySet<string>): { layout: LayoutDraft; ids: string[] } | null {
  const chosen = layout.parts.filter((p) => ids.has(p.id) && p.type !== "pitch");
  if (chosen.length === 0 || layout.parts.length + chosen.length > LAYOUT_LIMITS.parts) return null;
  const parts = [...layout.parts];
  const made: string[] = [];
  const box = boxOfParts(chosen) as Box;
  // Un seul composant trouve sa place ; un ensemble garde sa forme et se décale de sa largeur.
  const dx = box.x1 + (box.x1 - box.x0) + 3 <= layout.w / 2 ? box.x1 - box.x0 + 3 : box.x0 - (box.x1 - box.x0) - 3 >= -layout.w / 2 ? box.x0 - box.x1 - 3 : 3;
  for (const p of chosen) {
    const id = nextId(parts);
    const beside = { x: p.x + dx, z: p.z + (dx === 3 ? 3 : 0) };
    const spot = (chosen.length === 1 && freeSpot(layout, { ...p, id }, { x: p.x + dx, z: p.z })) || beside;
    parts.push({ ...p, id, x: round1(clamp(spot.x, -layout.w / 2, layout.w / 2)), z: round1(clamp(spot.z, -layout.d / 2, layout.d / 2)) });
    made.push(id);
  }
  return { layout: { ...layout, parts }, ids: made };
}

// --- aligner --------------------------------------------------------------------------

/** Une ligne d'alignement à montrer : `x` constant ou `z` constant, sur une longueur. */
export interface Guide {
  axis: "x" | "z";
  at: number;
  from: number;
  to: number;
}

/**
 * Où s'accroche une sélection qu'on déplace : d'abord un bord ou un milieu d'un
 * voisin à moins de `reach` mètres, sinon la grille. Rend le déplacement corrigé
 * et les lignes à montrer.
 */
export function snapMove(moving: Box, others: readonly Box[], dx: number, dz: number, grid: number, reach: number): { dx: number; dz: number; guides: Guide[] } {
  const guides: Guide[] = [];
  const axis = (a0: number, a1: number, d: number, pick: (b: Box) => [number, number]): { d: number; hit: { at: number; box: Box } | null } => {
    let best: { d: number; off: number; at: number; box: Box } | null = null;
    const mine = [a0 + d, (a0 + a1) / 2 + d, a1 + d];
    for (const box of others) {
      const [b0, b1] = pick(box);
      const theirs = [b0, (b0 + b1) / 2, b1];
      mine.forEach((m, i) =>
        theirs.forEach((t, j) => {
          // Un milieu ne s'aligne que sur un milieu.
          if ((i === 1) !== (j === 1)) return;
          const off = Math.abs(t - m);
          if (off <= reach && (!best || off < best.off - 1e-6)) best = { d: d + t - m, off, at: t, box };
        }),
      );
    }
    const hit = best as { d: number; at: number; box: Box } | null;
    if (hit) return { d: hit.d, hit };
    // La grille porte le centre : c'est lui que la fiche du composant annonce.
    const centre = (a0 + a1) / 2;
    return { d: grid > 0 ? Math.round((centre + d) / grid) * grid - centre : d, hit: null };
  };
  const x = axis(moving.x0, moving.x1, dx, (b) => [b.x0, b.x1]);
  const z = axis(moving.z0, moving.z1, dz, (b) => [b.z0, b.z1]);
  if (x.hit) guides.push({ axis: "x", at: x.hit.at, from: Math.min(moving.z0 + z.d, x.hit.box.z0), to: Math.max(moving.z1 + z.d, x.hit.box.z1) });
  if (z.hit) guides.push({ axis: "z", at: z.hit.at, from: Math.min(moving.x0 + x.d, z.hit.box.x0), to: Math.max(moving.x1 + x.d, z.hit.box.x1) });
  return { dx: x.d, dz: z.d, guides };
}
