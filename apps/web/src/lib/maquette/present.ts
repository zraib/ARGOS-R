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
import type { ServiceKind, ShelterConfig, SitePlan } from "./types";

/** Les champs d'une fiche d'abri que la maquette lit. */
export type ShelterFields = Pick<ShelterConfig, "id" | "nom" | "kind" | "building" | "tents" | "perTent" | "capacity" | "occupants" | "adults" | "children" | "elderly" | "supplies"> & {
  needItems?: readonly ShelterNeed[] | null;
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
    capacity: s.capacity,
    occupants: s.occupants,
    adults: s.adults,
    children: s.children,
    elderly: s.elderly,
    supplies: s.supplies,
    needItems: s.needItems ?? [],
    staff: extra.staff,
    vehicles: extra.vehicles,
  };
}

/** Ce qu'on peut faire varier sans toucher à la fiche. */
export type SiteDraft = Pick<ShelterConfig, "kind" | "building" | "tents" | "perTent" | "capacity" | "occupants">;

/** Les réglages de départ d'un essai : ceux de la fiche, complétés de quoi passer d'un type à l'autre. */
export function draftOf(c: ShelterConfig): SiteDraft {
  const perTent = c.perTent || 6;
  return {
    kind: c.kind ?? null,
    building: c.building ?? "autre",
    tents: c.tents || Math.max(1, Math.ceil(c.capacity / perTent)),
    perTent,
    capacity: c.capacity,
    occupants: c.occupants,
  };
}

/**
 * La configuration d'un essai. Les âges recensés suivent les hébergés dans la
 * même proportion ; ce que le recensement ne couvre pas reste non recensé.
 */
export function simulate(c: ShelterConfig, d: SiteDraft): ShelterConfig {
  const k = c.occupants > 0 ? d.occupants / c.occupants : 0;
  const age = (v: number) => Math.round(Math.max(0, v) * k);
  const capacity = d.kind === "tentes" ? Math.max(1, d.tents ?? 1) * Math.max(1, d.perTent ?? 1) : d.capacity;
  return { ...c, ...d, capacity, adults: age(c.adults), children: age(c.children), elderly: age(c.elderly) };
}

/** Un essai qui ne change rien n'est pas un essai. */
export const sameSite = (a: ShelterConfig, b: ShelterConfig): boolean =>
  (a.kind ?? null) === (b.kind ?? null) &&
  a.occupants === b.occupants &&
  (a.kind === "tentes" ? a.tents === b.tents && a.perTent === b.perTent : a.capacity === b.capacity && (a.kind !== "dur" || (a.building ?? "autre") === (b.building ?? "autre")));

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
  /** Le plus grand passe devant quand deux étiquettes se gênent. */
  weight: number;
}

const SERVICE_ORDER: readonly ServiceKind[] = ["reception", "medical", "water", "kitchen", "store", "children", "parking"];

/** Les points à étiqueter : les ensembles de cellules, les services, ou les deux. */
export function siteLabels(plan: SitePlan, o: { groups: boolean; services: boolean; toilets: boolean; cut: number | null }): SiteLabel[] {
  const out: SiteLabel[] = [];
  const top = (g: number): number => {
    if (plan.form === "camp") return (plan.tent?.ridge ?? 2.5) + 1.2;
    const hall = plan.halls[g];
    if (hall) return o.cut === null ? hall.crown + 1 : 3.4;
    const levels = plan.wings[g]?.levels ?? 1;
    return Math.min(levels, (o.cut ?? levels - 1) + 1) * STOREY_M + 1.6;
  };
  if (o.groups) {
    const most = Math.max(1, ...plan.groups.map((g) => g.beds));
    plan.groups.forEach((g, i) =>
      out.push({ id: `g:${g.code}`, group: g.code, x: g.x, y: top(i), z: g.z, beds: g.beds, used: g.used, count: g.cells, missing: false, weight: 100 + (40 * g.beds) / most - i * 0.01 }),
    );
  }
  if (o.services) {
    SERVICE_ORDER.forEach((kind, i) => {
      const units = plan.services.filter((s) => s.kind === kind);
      if (units.length === 0) return;
      const b = boundsOf(units);
      const missing = !!plan.missing[kind];
      const count = kind === "water" ? units.filter((u) => u.tankM3 === undefined).length : units.reduce((n, u) => n + u.count, 0);
      out.push({ id: `s:${kind}`, service: kind, x: (b.x0 + b.x1) / 2, y: 5.2, z: (b.z0 + b.z1) / 2, beds: 0, used: 0, count, missing, weight: (missing ? 200 : 60) - i });
    });
  }
  if (o.toilets) {
    plan.services
      .filter((s) => s.kind === "toilets")
      .forEach((s, i) => out.push({ id: `t:${i}`, service: "toilets", x: s.x, y: 3.6, z: s.z, beds: 0, used: 0, count: s.count, missing: !!plan.missing.toilets, weight: (plan.missing.toilets ? 190 : 50) - i * 0.01 }));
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

/** D'où vient un chiffre : la fiche, un repère humanitaire, ou l'implantation type. */
export type Source = "record" | "norm" | "layout";

export type InventoryKey = "tents" | "rooms" | "bays" | "places" | "occupants" | "toilets" | "taps" | "water" | "covered" | "land" | "supplies" | "vehicles";

export interface InventoryRow {
  key: InventoryKey;
  /** À pleine capacité ; `null` quand la question ne se pose pas (des hébergés, un niveau de stock). */
  full: number | null;
  /** Pour les hébergés du moment. */
  now: number | null;
  source: Source;
  /** Le service que la caméra peut aller montrer. */
  service?: ServiceKind;
}

/** Ce que la maquette dessine, et d'où vient chaque chiffre. */
export function inventory(plan: SitePlan): InventoryRow[] {
  const { sizing } = plan;
  const vehicles = plan.services.filter((s) => s.kind === "parking").reduce((n, s) => n + s.count, 0);
  const record = (key: InventoryKey, full: number | null, now: number | null = null, service?: ServiceKind): InventoryRow => ({ key, full, now, source: "record", service });
  const norm = (key: InventoryKey, full: number, now: number | null = null, service?: ServiceKind): InventoryRow => ({ key, full, now, source: "norm", service });
  const rows: InventoryRow[] = [
    plan.tents
      ? { key: "tents", full: plan.tents.count, now: null, source: plan.tents.recorded ? "record" : "layout" }
      : { key: plan.halls.length > 0 ? "bays" : "rooms", full: plan.places.length, now: null, source: "layout" },
    record("places", plan.capacity),
    record("occupants", null, plan.occupants),
    norm("toilets", sizing.toilets.full, sizing.toilets.now, "toilets"),
    norm("taps", sizing.taps.full, sizing.taps.now, "water"),
    norm("water", sizing.waterM3.full, sizing.waterM3.now, "water"),
    norm("covered", sizing.coveredM2),
  ];
  if (sizing.landM2 !== null) rows.push(norm("land", sizing.landM2));
  rows.push(record("supplies", null, null, "store"));
  if (vehicles > 0) rows.push(record("vehicles", vehicles, null, "parking"));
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
    areaM2: Math.round(p.kind === "tent" && plan.tent ? plan.tent.areaM2 : p.w * p.d),
    ...nearestServices(plan, p.code),
  };
}
