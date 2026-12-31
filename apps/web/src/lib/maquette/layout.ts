// ============================================================================
// IRIS — le plan composé d'un abri : dessiné, tiré d'une implantation type,
// et contrôlé (ADR 0054)
//
//  • `planLayout` : les composants posés deviennent un plan de site, le même
//    objet que celui des implantations calculées ; la 3D et le plan à plat le
//    dessinent sans savoir d'où il vient.
//  • `layoutOf` : une implantation calculée devient des composants, pour partir
//    d'un site plausible plutôt que d'une page blanche.
//  • `checkLayout` : ce qui ne va pas. Deux composants au même endroit ou hors
//    du terrain empêchent d'enregistrer ; une latrine trop loin est un conseil.
// ============================================================================

import { HALL_LOBBY } from "./building";
import { boundsOf, extent, toSite } from "./geometry";
import { SITE_NORMS } from "./norms";
import { CROWDED_M2, LAYOUT_LIMITS, areaPerPerson, boxOf, cachedPartPlan, degrees, isBuilding, isLodging, newPart, param, partBeds, partCodes, partRect, partSolids, type LayoutDraft, type ShelterLayout, type ShelterPart } from "./parts";
import { siteSizing } from "./services";
import type { Hall, Place, PlaceGroup, Rect, ServiceUnit, ShelterConfig, SiteForm, SitePlan, TentModel, Wing } from "./types";

// --- dessiner -------------------------------------------------------------------------

export interface ComposedPlan {
  site: { w: number; d: number };
  gateX: number;
  levels: number;
  tentModels: TentModel[];
  wanted: number;
  places: Place[];
  groups: PlaceGroup[];
  wings: Wing[];
  halls: Hall[];
  services: ServiceUnit[];
  masts: { x: number; z: number }[];
  roads: Rect[];
  paved: Rect[];
  walk: Rect[];
  trees: { x: number; z: number }[];
  pitch: Rect | null;
  solids: Rect[];
}

export function layoutForm(parts: readonly ShelterPart[]): SiteForm {
  const has = (t: ShelterPart["type"]) => parts.some((p) => p.type === t);
  if (has("tents")) return parts.some((p) => isBuilding(p.type)) ? "hybrid" : "camp";
  return has("wing") ? "school" : has("dorm") ? "residence" : has("hall") ? "hall" : "camp";
}

export function planLayout(layout: ShelterLayout, supplies: ShelterConfig["supplies"]): ComposedPlan {
  const out: ComposedPlan = { site: { w: layout.w, d: layout.d }, gateX: layout.gateX, levels: 1, tentModels: [], wanted: 0, places: [], groups: [], wings: [], halls: [], services: [], masts: [], roads: [], paved: [], walk: [], trees: [], pitch: null, solids: [] };
  const codes = partCodes(layout.parts);
  // Les bâtiments d'abord : la répartition calculée remplit les murs avant la toile.
  const ordered = [...layout.parts.filter((p) => p.type !== "tents"), ...layout.parts.filter((p) => p.type === "tents")];
  for (const p of ordered) {
    const local = cachedPartPlan(p, supplies);
    const at = partRect(p);
    const put = <T extends { x: number; z: number; rot?: number }>(o: T): T & { rot: number } => ({ ...o, ...toSite(at, o.x, o.z), rot: at.rot + (o.rot ?? 0) });
    let model = 0;
    if (local.tent) {
      const { w, d, form } = local.tent;
      model = out.tentModels.findIndex((t) => t.w === w && t.d === d && t.form === form);
      if (model < 0) model = out.tentModels.push(local.tent) - 1;
      out.wanted += param(p, "count");
    }
    const code = codes.get(p.id) ?? p.id;
    for (const v of local.places) out.places.push({ ...put(v), code: `${code}-${v.code}`, group: out.groups.length, used: 0, ...(local.tent ? { model } : {}) });
    for (const g of local.groups) out.groups.push({ ...put(g), code, used: 0 });
    out.wings.push(...local.wings.map(put));
    out.halls.push(...local.halls.map(put));
    out.services.push(...local.services.map(put));
    out.masts.push(...local.masts.map(put));
    out.trees.push(...local.trees.map(put));
    out.roads.push(...local.roads.map(put));
    out.paved.push(...local.paved.map(put));
    out.walk.push(...local.walk.map(put));
    out.solids.push(...local.solids.map(put));
    if (local.pitch) out.pitch ??= put(local.pitch);
    out.levels = Math.max(out.levels, ...local.wings.map((w) => w.levels));
  }
  return out;
}

// --- partir de l'implantation type ----------------------------------------------------

const round1 = (v: number) => Math.round(v * 10) / 10 || 0;

/** Une implantation calculée, en composants ; `null` si le site dépasse ce qu'un plan à la main peut tenir. */
export function layoutOf(plan: SitePlan): LayoutDraft | null {
  const parts: ShelterPart[] = [];
  const add = (type: ShelterPart["type"], at: { x: number; z: number; rot?: number }, over: Partial<ShelterPart> = {}) =>
    parts.push(newPart(type, `p${parts.length + 1}`, { x: round1(at.x), z: round1(at.z), rot: degrees(at.rot ?? 0), ...over }));

  // Une voie se décrit dans le sens de sa longueur ; celles du calcul sont droites, d'est en ouest ou du nord au sud.
  for (const r of plan.roads) add("road", { ...r, rot: r.d > r.w ? Math.PI / 2 : 0 }, { w: round1(Math.max(r.w, r.d)), d: round1(Math.min(r.w, r.d)) });
  if (plan.pitch) add("pitch", plan.pitch);
  const tents: PlaceGroup[] = [];
  let [wings, halls] = [0, 0];
  plan.groups.forEach((g) => {
    if (g.kind === "tents") return tents.push(g);
    if (g.kind === "hall") {
      const h = plan.halls[halls++];
      return add("hall", { ...toSite(h, 0, HALL_LOBBY / 2), rot: h.rot }, { beds: Math.max(1, g.beds) });
    }
    const w = plan.wings[wings++];
    return add(g.kind, w, { rooms: w.rooms, levels: w.levels, beds: Math.max(1, g.beds) });
  });
  for (const g of tents) {
    const cells = plan.places.filter((p) => plan.groups[p.group] === g);
    const b = boundsOf(cells);
    add("tents", { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, { count: cells.length, perTent: cells[0].beds, rows: 2 });
  }
  // Un point d'eau est une file de réservoirs puis ses robinets : un seul composant.
  let point: ServiceUnit[] = [];
  const drain = () => {
    if (point.length === 0) return;
    const tanks = point.filter((u) => u.tankM3 !== undefined);
    const taps = point.length - tanks.length;
    const over = { tanks: tanks.length, tankM3: tanks[0]?.tankM3 ?? 5, taps };
    const local = boundsOf(cachedPartPlan(newPart("water", "w", over)).services);
    const b = boundsOf(point);
    add("water", { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 - (local.z0 + local.z1) / 2 }, over);
    point = [];
  };
  for (const s of plan.services) {
    if (s.kind === "water") {
      if (s.tankM3 !== undefined && point.some((u) => u.tankM3 === undefined)) drain();
      point.push(s);
      continue;
    }
    drain();
    if (s.kind === "lighting") continue;
    add(s.kind, s, s.kind === "toilets" || s.kind === "parking" ? { count: s.count } : {});
  }
  drain();
  for (const m of plan.masts) add("mast", m);
  for (const t of plan.trees) if (Math.abs(t.x) < plan.site.w / 2 - 1 && Math.abs(t.z) < plan.site.d / 2 - 1) add("tree", t);

  const [w, d] = [Math.max(LAYOUT_LIMITS.siteMin, round1(plan.site.w)), Math.max(LAYOUT_LIMITS.siteMin, round1(plan.site.d))];
  if (plan.drawnBeds < plan.capacity || w > LAYOUT_LIMITS.siteMax || d > LAYOUT_LIMITS.siteMax || parts.length > LAYOUT_LIMITS.parts) return null;
  return { w, d, gateX: round1(plan.gateX), parts };
}

/** Un terrain nu, pour composer depuis rien. */
export const emptyLayout = (): LayoutDraft => ({ w: 80, d: 60, gateX: 0, parts: [newPart("road", "p1", { z: 20, rot: 90, w: 20, d: 5 })] });

// --- compter --------------------------------------------------------------------------

export interface LayoutTotals {
  kind: "tentes" | "dur" | "hybride" | null;
  beds: number;
  hardBeds: number;
  tents: number;
  /** Personnes par tente quand elles sont toutes pareilles. */
  perTent: number | null;
  toilets: number;
  taps: number;
  /** Eau en stock, en m³. */
  waterM3: number;
}

/** Ce que le plan offre ; le serveur en tire le même type et la même capacité. */
export function layoutTotals(parts: readonly ShelterPart[]): LayoutTotals {
  const t: LayoutTotals = { kind: null, beds: 0, hardBeds: 0, tents: 0, perTent: null, toilets: 0, taps: 0, waterM3: 0 };
  const sizes = new Set<number>();
  for (const p of parts) {
    const beds = partBeds(p);
    t.beds += beds;
    if (isBuilding(p.type)) t.hardBeds += beds;
    else if (p.type === "tents") {
      t.tents += param(p, "count");
      sizes.add(param(p, "perTent"));
    } else if (p.type === "toilets") t.toilets += param(p, "count");
    else if (p.type === "water") {
      t.taps += param(p, "taps");
      t.waterM3 += param(p, "tanks") * param(p, "tankM3");
    }
  }
  if (t.beds > 0) t.kind = t.tents === 0 ? "dur" : t.hardBeds === 0 ? "tentes" : "hybride";
  if (sizes.size === 1) t.perTent = [...sizes][0];
  return t;
}

/** Une fiche lue avec ce plan : le type, les tentes et la capacité sont ceux des composants, comme au serveur. */
export function withLayout(c: ShelterConfig, layout: LayoutDraft): ShelterConfig {
  const t = layoutTotals(layout.parts);
  return { ...c, layout, kind: t.kind ?? c.kind, capacity: t.beds, hardCapacity: t.hardBeds, tents: t.tents || null, perTent: t.perTent };
}

/** Les repères Sphère pour les places de ce plan. */
export const layoutSizing = (t: LayoutTotals) => siteSizing({ capacity: t.beds, occupants: 0, kind: t.kind, hardCapacity: t.hardBeds } as ShelterConfig);

// --- contrôler ------------------------------------------------------------------------

export type LayoutIssue =
  | { kind: "overlap"; ids: [string, string] }
  | { kind: "outside"; ids: [string] }
  | { kind: "far_toilet"; ids: [string]; m: number | null }
  | { kind: "tent_gap"; ids: [string, string]; m: number }
  | { kind: "crowded"; ids: [string]; m2: number };

/** Ces deux-là ne peuvent pas exister sur le terrain : le plan ne s'enregistre pas. */
export const isBlocking = (i: LayoutIssue) => i.kind === "overlap" || i.kind === "outside";
/** Entre deux tentes, au moins 2 m : le feu ne doit pas sauter de l'une à l'autre (HCR). */
export const TENT_GAP_M = 2;
/** Au-dessous, deux bords qui se touchent ne se recouvrent pas. */
const SLACK = 0.15;

const axes = (r: Rect) => {
  const a = r.rot ?? 0;
  return [
    { x: Math.cos(a), z: -Math.sin(a) },
    { x: Math.sin(a), z: Math.cos(a) },
  ];
};

/** L'écart entre deux rectangles tournés : négatif quand ils se recouvrent, sinon la distance minorée entre leurs bords. */
export function gapBetween(a: Rect, b: Rect): number {
  const half = (r: Rect, n: { x: number; z: number }) => axes(r).reduce((s, u, i) => s + Math.abs(u.x * n.x + u.z * n.z) * (i === 0 ? r.w : r.d) * 0.5, 0);
  let gap = -Infinity;
  for (const n of [...axes(a), ...axes(b)]) gap = Math.max(gap, Math.abs((b.x - a.x) * n.x + (b.z - a.z) * n.z) - half(a, n) - half(b, n));
  return gap;
}

export function checkLayout(layout: LayoutDraft): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const items = layout.parts.map((p) => ({ p, box: boxOf(partRect(p)), solids: partSolids(p) }));
  const [hw, hd] = [layout.w / 2 + SLACK, layout.d / 2 + SLACK];
  for (const { p, box, solids } of items) {
    const out = (b: { x0: number; x1: number; z0: number; z1: number }) => b.x0 < -hw || b.x1 > hw || b.z0 < -hd || b.z1 > hd;
    if (solids.length > 0 ? solids.some((s) => out(boxOf(s))) : out(box)) issues.push({ kind: "outside", ids: [p.id] });
  }
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (a.solids.length === 0) continue;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      const near = a.p.type === "tents" && b.p.type === "tents" ? TENT_GAP_M : 0;
      if (b.solids.length === 0 || a.box.x0 - near > b.box.x1 || b.box.x0 - near > a.box.x1 || a.box.z0 - near > b.box.z1 || b.box.z0 - near > a.box.z1) continue;
      let gap = Infinity;
      for (const s of a.solids) for (const t of b.solids) gap = Math.min(gap, gapBetween(s, t));
      if (gap < -SLACK) issues.push({ kind: "overlap", ids: [a.p.id, b.p.id] });
      else if (gap < near - SLACK) issues.push({ kind: "tent_gap", ids: [a.p.id, b.p.id], m: Math.max(0, Math.round(gap * 10) / 10) });
    }
  }
  const cabins = items.filter((i) => i.p.type === "toilets").map((i) => partRect(i.p));
  for (const { p, solids } of items) {
    if (!isLodging(p.type)) continue;
    // Du lit le plus éloigné au bloc le plus proche, à plat.
    const far = Math.max(...solids.map((s) => Math.min(...cabins.map((c) => distance(s, c)))));
    if (far > SITE_NORMS.toiletMaxM) issues.push({ kind: "far_toilet", ids: [p.id], m: Number.isFinite(far) ? Math.round(far) : null });
    const m2 = areaPerPerson(p);
    if (m2 !== null && m2 < CROWDED_M2 - 0.05) issues.push({ kind: "crowded", ids: [p.id], m2 });
  }
  return issues;
}

/** Du centre d'un logement au bord d'un bloc. */
function distance(from: Rect, to: Rect): number {
  const e = extent(to);
  return Math.hypot(Math.max(0, Math.abs(to.x - from.x) - e.w / 2), Math.max(0, Math.abs(to.z - from.z) - e.d / 2));
}
