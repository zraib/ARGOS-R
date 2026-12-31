// ============================================================================
// IRIS — ce que l'écran dit d'une maquette d'abri (ADR 0038)
//
// Entre le plan de site (des mètres) et l'écran (des mots) : la fiche lue
// comme une configuration, l'essai d'une autre configuration sans rien
// enregistrer, les points à étiqueter, l'inventaire de ce qui est dessiné avec
// SA SOURCE (la fiche, le repère, le calcul), et la lecture d'une cellule.
// Rien ici ne connaît la langue ni three.js.
// ============================================================================

import type { ShelterNeed } from "@/lib/shelter-needs";
import { boundsOf, extent } from "./geometry";
import { STOREY_M } from "./norms";
import type { ShelterLayout } from "./parts";
import type { ServiceKind, ServiceUnit, ShelterConfig, SitePlan } from "./types";

/** Les champs d'une fiche d'abri que la maquette lit. */
export type ShelterFields = Pick<ShelterConfig, "id" | "nom" | "kind" | "building" | "tents" | "perTent" | "capacity" | "occupants" | "adults" | "children" | "elderly" | "supplies"> & {
  needItems?: readonly ShelterNeed[] | null;
  hardCapacity?: number | null;
  layout?: ShelterLayout | null;
};

/** `staff` : l'encadrement EN POSTE tel que la fiche le retient ; `vehicles` : le parc, quand le compte le lit. */
export function configOf(s: ShelterFields, extra: { staff: number; vehicles?: number }): ShelterConfig {
  return {
    id: s.id,
    nom: s.nom,
    kind: s.kind ?? null,
    building: s.building ?? null,
    tents: s.tents ?? null,
    perTent: s.perTent ?? null,
    hardCapacity: s.hardCapacity ?? null,
    capacity: s.capacity,
    occupants: s.occupants,
    adults: s.adults,
    children: s.children,
    elderly: s.elderly,
    supplies: s.supplies,
    needItems: s.needItems ?? [],
    staff: extra.staff,
    vehicles: extra.vehicles,
    layout: s.layout ?? null,
  };
}

/** Un abri qui s'ouvre : personne encore, rien de réglé. */
export const blankConfig = (over: Partial<ShelterConfig> = {}): ShelterConfig => ({
  id: "", nom: "", kind: null, building: null, tents: null, perTent: null, hardCapacity: null, layout: null,
  capacity: 0, occupants: 0, adults: 0, children: 0, elderly: 0, staff: 0, supplies: "ok", needItems: [], ...over,
});

/** Ce qu'on peut faire varier sans toucher à la fiche. */
export type SiteDraft = Pick<ShelterConfig, "kind" | "building" | "tents" | "perTent" | "hardCapacity" | "capacity" | "occupants">;

/** Les réglages de départ d'un essai : ceux de la fiche, complétés de quoi passer d'un type à l'autre. */
export function draftOf(c: ShelterConfig): SiteDraft {
  const perTent = c.perTent || 6;
  const hardCapacity = c.hardCapacity || c.capacity;
  return {
    kind: c.kind ?? null,
    building: c.building ?? "autre",
    tents: c.tents || Math.max(1, Math.ceil(c.capacity / perTent)),
    perTent,
    hardCapacity,
    capacity: c.capacity,
    occupants: c.occupants,
  };
}

/**
 * L'essai, passé à un autre type. Un site qui devient hybride garde ce qu'il a
 * et y ajoute moitié plus : des tentes devant un bâtiment, un bâtiment près
 * d'un camp.
 */
export function asKind(c: ShelterConfig, d: SiteDraft, kind: NonNullable<ShelterConfig["kind"]>): SiteDraft {
  if (kind !== "hybride" || c.kind === "hybride") return { ...d, kind };
  const more = Math.max(1, Math.ceil(c.capacity / 2));
  return c.kind === "tentes" ? { ...d, kind, hardCapacity: more } : { ...d, kind, hardCapacity: d.capacity, tents: Math.max(1, Math.ceil(more / (d.perTent || 6))) };
}

/**
 * La configuration d'un essai. Les âges recensés suivent les hébergés dans la
 * même proportion ; ce que le recensement ne couvre pas reste non recensé.
 */
export function simulate(c: ShelterConfig, d: SiteDraft): ShelterConfig {
  const k = c.occupants > 0 ? d.occupants / c.occupants : 0;
  const age = (v: number) => Math.round(Math.max(0, v) * k);
  const tented = Math.max(1, d.tents ?? 1) * Math.max(1, d.perTent ?? 1);
  const capacity = d.kind === "tentes" ? tented : d.kind === "hybride" ? tented + Math.max(1, d.hardCapacity ?? 1) : d.capacity;
  // Un plan composé vaut pour ses composants : un autre type ou d'autres tentes, et l'on revient à l'implantation type.
  const start = draftOf(c);
  const kept = c.layout && (["kind", "building", "tents", "perTent", "hardCapacity", "capacity"] as const).every((k) => d[k] === start[k]);
  if (kept) return { ...c, occupants: d.occupants, adults: age(c.adults), children: age(c.children), elderly: age(c.elderly) };
  return { ...c, ...d, layout: null, capacity, adults: age(c.adults), children: age(c.children), elderly: age(c.elderly) };
}

/** Un essai qui ne change rien n'est pas un essai. */
export const sameSite = (a: ShelterConfig, b: ShelterConfig): boolean =>
  (a.kind ?? null) === (b.kind ?? null) &&
  a.occupants === b.occupants &&
  !a.layout === !b.layout &&
  (a.kind === "tentes"
    ? a.tents === b.tents && a.perTent === b.perTent
    : a.kind === "hybride"
      ? a.tents === b.tents && a.perTent === b.perTent && a.hardCapacity === b.hardCapacity && (a.building ?? "autre") === (b.building ?? "autre")
      : a.capacity === b.capacity && (a.kind !== "dur" || (a.building ?? "autre") === (b.building ?? "autre")));

// --- étiquettes -----------------------------------------------------------------------

export interface SiteLabel {
  id: string;
  /** Un ensemble de cellules (îlot, aile, salle) ou un service. */
  group?: string;
  service?: ServiceKind;
  x: number;
  y: number;
  z: number;
  beds: number;
  used: number;
  /** Cabines ou robinets réunis sous l'étiquette. */
  count: number;
  missing: boolean;
  /** Le bord sud de ce qu'on nomme : sur un plan, le mot s'écrit dessous. */
  foot: number;
  /** Le plus grand passe devant quand deux étiquettes se gênent. */
  weight: number;
}

const SERVICE_ORDER: readonly ServiceKind[] = ["reception", "medical", "water", "kitchen", "store", "children", "parking"];

/** Les unités d'un service qui se touchent presque ne font qu'un lieu. */
function clusters(units: readonly ServiceUnit[], reach = 12): ServiceUnit[][] {
  const out: ServiceUnit[][] = [];
  for (const u of units) {
    const near = out.filter((c) => c.some((v) => Math.hypot(u.x - v.x, u.z - v.z) <= reach + (u.w + v.w) / 2));
    const merged = [...near.flat(), u];
    for (const c of near) out.splice(out.indexOf(c), 1);
    out.push(merged);
  }
  return out;
}

/** Les points à étiqueter : les ensembles de cellules, les services, ou les deux. */
export function siteLabels(plan: SitePlan, o: { groups: boolean; services: boolean; toilets: boolean; cut: number | null }): SiteLabel[] {
  const out: SiteLabel[] = [];
  const top = (g: SitePlan["groups"][number]): number => {
    if (g.kind === "tents") return g.top + 1.2;
    if (g.kind === "hall") return o.cut === null ? g.top + 1 : 3.4;
    const levels = Math.round(g.top / STOREY_M);
    return Math.min(levels, (o.cut ?? levels - 1) + 1) * STOREY_M + 1.6;
  };
  if (o.groups) {
    const most = Math.max(1, ...plan.groups.map((g) => g.beds));
    plan.groups.forEach((g, i) =>
      out.push({ id: `g:${g.code}`, group: g.code, x: g.x, y: top(g), z: g.z, beds: g.beds, used: g.used, count: g.cells, missing: false, foot: g.z, weight: 100 + (40 * g.beds) / most - i * 0.01 }),
    );
  }
  if (o.services) {
    SERVICE_ORDER.forEach((kind, i) => {
      // Deux points d'eau éloignés portent chacun leur nom : une étiquette entre les deux ne désignerait rien.
      clusters(plan.services.filter((s) => s.kind === kind)).forEach((units, at) => {
        const b = boundsOf(units);
        const missing = !!plan.missing[kind];
        const count = kind === "water" ? units.filter((u) => u.tankM3 === undefined).length : units.reduce((n, u) => n + u.count, 0);
        out.push({ id: at === 0 ? `s:${kind}` : `s:${kind}:${at}`, service: kind, x: (b.x0 + b.x1) / 2, y: 5.2, z: (b.z0 + b.z1) / 2, beds: 0, used: 0, count, missing, foot: b.z1, weight: (missing ? 200 : 60) - i - at * 0.01 });
      });
    });
  }
  if (o.toilets) {
    plan.services
      .filter((s) => s.kind === "toilets")
      .forEach((s, i) => out.push({ id: `t:${i}`, service: "toilets", x: s.x, y: 3.6, z: s.z, beds: 0, used: 0, count: s.count, missing: !!plan.missing.toilets, foot: boundsOf([s]).z1, weight: (plan.missing.toilets ? 190 : 50) - i * 0.01 }));
  }
  return out;
}

/** Les étiquettes qui se lisent sans se recouvrir, les plus importantes d'abord. */
export function declutter(points: readonly { id: string; x: number; y: number; w: number; h: number; weight: number; shown: boolean }[], gap = 4): Set<string> {
  const kept: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const out = new Set<string>();
  for (const p of [...points].filter((v) => v.shown).sort((a, b) => b.weight - a.weight)) {
    // L'étiquette est posée au-dessus de son point, centrée.
    const r = { x0: p.x - p.w / 2 - gap, x1: p.x + p.w / 2 + gap, y0: p.y - p.h - gap, y1: p.y + gap };
    if (kept.some((k) => r.x0 < k.x1 && r.x1 > k.x0 && r.y0 < k.y1 && r.y1 > k.y0)) continue;
    kept.push(r);
    out.add(p.id);
  }
  return out;
}

// --- inventaire -----------------------------------------------------------------------

/** D'où vient un chiffre : la fiche, un repère humanitaire, l'implantation type, ou le plan que le responsable a composé. */
export type Source = "record" | "norm" | "layout" | "plan";

export type InventoryKey = "tents" | "rooms" | "bays" | "places" | "occupants" | "toilets" | "taps" | "water" | "covered" | "land" | "supplies" | "vehicles";

export interface InventoryRow {
  key: InventoryKey;
  /** À pleine capacité ; `null` quand la question ne se pose pas (des hébergés, un niveau de stock). */
  full: number | null;
  /** Pour les hébergés du moment. */
  now: number | null;
  source: Source;
  /** Plan composé : ce qui est posé sur le terrain, en face de ce qu'il faudrait. */
  placed?: number;
  /** Le service que la caméra peut aller montrer. */
  service?: ServiceKind;
}

/** Les cabines, les robinets et l'eau réellement posés sur un plan composé ; `null` sur une implantation type, qui dessine ce qu'il faut. */
export function offered(plan: SitePlan): { toilets: number; taps: number; water: number } | null {
  if (!plan.composed) return null;
  const water = plan.services.filter((s) => s.kind === "water");
  return {
    toilets: plan.services.filter((s) => s.kind === "toilets").reduce((n, s) => n + s.count, 0),
    taps: water.filter((s) => s.tankM3 === undefined).length,
    water: water.reduce((n, s) => n + (s.tankM3 ?? 0), 0),
  };
}

/** Ce que la maquette dessine, et d'où vient chaque chiffre. */
export function inventory(plan: SitePlan): InventoryRow[] {
  const { sizing } = plan;
  const vehicles = plan.services.filter((s) => s.kind === "parking").reduce((n, s) => n + s.count, 0);
  const record = (key: InventoryKey, full: number | null, now: number | null = null, service?: ServiceKind): InventoryRow => ({ key, full, now, source: "record", service });
  const placed: Partial<Record<InventoryKey, number>> = offered(plan) ?? {};
  const norm = (key: InventoryKey, full: number, now: number | null = null, service?: ServiceKind): InventoryRow => ({ key, full, now, source: "norm", service, ...(placed[key] === undefined ? {} : { placed: placed[key] }) });
  const cells = (kind: "room" | "bay") => plan.places.filter((p) => p.kind === kind).length;
  const rows: InventoryRow[] = [
    ...(plan.tents ? [{ key: "tents", full: plan.tents.count, now: null, source: plan.composed ? "plan" : plan.tents.recorded ? "record" : "layout" } as const] : []),
    ...(["room", "bay"] as const).filter((kind) => cells(kind) > 0).map((kind): InventoryRow => ({ key: kind === "room" ? "rooms" : "bays", full: cells(kind), now: null, source: plan.composed ? "plan" : "layout" })),
    record("places", plan.capacity),
    record("occupants", null, plan.occupants),
    norm("toilets", sizing.toilets.full, sizing.toilets.now, "toilets"),
    norm("taps", sizing.taps.full, sizing.taps.now, "water"),
    norm("water", sizing.waterM3.full, sizing.waterM3.now, "water"),
    norm("covered", sizing.coveredM2),
  ];
  if (sizing.landM2 !== null) rows.push(norm("land", sizing.landM2));
  rows.push(record("supplies", null, null, "store"));
  if (vehicles > 0) rows.push({ ...record("vehicles", vehicles, null, "parking"), ...(plan.composed ? { source: "plan" } : {}) });
  return rows;
}

/** Où regarder pour voir un service : son centre et sa largeur. Les latrines, éparses, montrent leur premier bloc. */
export function serviceSpot(plan: SitePlan, kind: ServiceKind): { x: number; z: number; span: number } | null {
  if (kind === "lighting") return null;
  const units = plan.services.filter((s) => s.kind === kind);
  if (units.length === 0) return null;
  if (kind === "toilets") {
    const [u] = units;
    return { x: u.x, z: u.z, span: Math.max(extent(u).w, extent(u).d, 6) };
  }
  const b = boundsOf(units);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, span: Math.max(b.x1 - b.x0, b.z1 - b.z0, 6) };
}

// --- une cellule ----------------------------------------------------------------------

/** À quelle distance d'une cellule sont le robinet et la latrine les plus proches, à plat, dans l'implantation type. */
export function nearestServices(plan: SitePlan, code: string): { toiletM: number | null; tapM: number | null } {
  const p = plan.places.find((v) => v.code === code);
  if (!p) return { toiletM: null, tapM: null };
  const near = (ok: (s: SitePlan["services"][number]) => boolean) => {
    // Jusqu'au bord du bloc : un rang de huit cabines s'aborde par la première.
    const all = plan.services.filter(ok).map((s) => {
      const e = extent(s);
      return Math.hypot(Math.max(0, Math.abs(s.x - p.x) - e.w / 2), Math.max(0, Math.abs(s.z - p.z) - e.d / 2));
    });
    return all.length > 0 ? Math.round(Math.min(...all)) : null;
  };
  return { toiletM: near((s) => s.kind === "toilets"), tapM: near((s) => s.kind === "water" && s.tankM3 === undefined) };
}

export interface PlaceFacts {
  code: string;
  kind: SitePlan["places"][number]["kind"];
  group: string;
  level: number;
  beds: number;
  used: number;
  areaM2: number;
  toiletM: number | null;
  tapM: number | null;
}

export function placeFacts(plan: SitePlan, code: string | null): PlaceFacts | null {
  const p = code === null ? undefined : plan.places.find((v) => v.code === code);
  if (!p) return null;
  return {
    code: p.code,
    kind: p.kind,
    group: plan.groups[p.group]?.code ?? "",
    level: p.level,
    beds: p.beds,
    used: p.used,
    areaM2: Math.round(p.model !== undefined ? plan.tentModels[p.model].areaM2 : p.w * p.d),
    ...nearestServices(plan, p.code),
  };
}
