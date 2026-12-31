// ============================================================================
// IRIS — tableau de bord de la section Capacité : lectures pures
//
// Trois questions d'un état-major : la chaîne de prise en charge tient-elle
// (de l'équipe qui part au lit qui reçoit) ? qu'est-ce qui appelle une décision
// maintenant ? où, région par région, reste-t-il de la capacité ? Chaque
// lecture ne porte que sur les registres que le compte lit : une source absente
// est `null`, et ce qui en dépend se tait.
// ============================================================================

import { fieldFree } from "@/lib/field-hospitals";
import { nearestCity } from "@/lib/geo";
import { shelterReading } from "@/lib/entites";
import { presentBodies } from "@/lib/morgue";
import { isFree, type EngagementView, type PersonCard, type StockEntry, type VehicleCard } from "@/lib/registres";
import { freeIcu, hospitalLoad, isSanitary, networkFigures } from "@/lib/soins";
import type { FlowLink } from "@/lib/charts/flow";
import type { Shelter } from "@/lib/data/modules";
import type { City, FieldHospital, Hospital, MorgueSite, MortuaryRecord, Unit } from "@/lib/types";
import { capabilityCoverage, uncovered } from "@/lib/dashboards/unites";
import type { Capability } from "@/lib/reco";

/** Seuils communs de la section : tendu, puis critique. */
export const TIGHT = 75;
export const FULL = 92;

export type Level = "ok" | "tight" | "full";
export const levelOf = (pct: number): Level => (pct >= FULL ? "full" : pct >= TIGHT ? "tight" : "ok");
const pctOf = (n: number, total: number) => (total > 0 ? Math.round((100 * n) / total) : 0);

// --- la chaîne de prise en charge ----------------------------------------------

export type LinkKey = "rescue" | "evac" | "field" | "beds" | "icu" | "shelter" | "morgue";

export interface ChainLink {
  key: LinkKey;
  /** Ce qui reste disponible, sur ce qui existe. */
  free: number;
  total: number;
  /** Part déjà prise (0–100). */
  pct: number;
  level: Level;
}

export interface ChainInput {
  units: readonly Unit[] | null;
  vehicles: readonly VehicleCard[] | null;
  hospitals: readonly Hospital[] | null;
  fields: readonly FieldHospital[] | null;
  shelters: readonly Shelter[] | null;
  morgues: readonly MorgueSite[] | null;
  records: readonly MortuaryRecord[] | null;
}

/** Une morgue mobile repliée n'est pas dans le réseau, un site fermé n'accueille plus. */
export const openMorgues = (sites: readonly MorgueSite[]): MorgueSite[] => sites.filter((s) => s.statut !== "closed" && !(s.kind === "mobile" && !s.deployment));

/** Les maillons lisibles de la chaîne, dans l'ordre du parcours d'une victime. Un maillon sans capacité déclarée n'y est pas. */
export function careChain(x: ChainInput): ChainLink[] {
  const link = (key: LinkKey, free: number, total: number, used = total - free): ChainLink | null => {
    if (total <= 0) return null;
    const pct = Math.max(0, Math.min(100, pctOf(used, total)));
    return { key, free: Math.max(0, free), total, pct, level: levelOf(pct) };
  };
  const out: (ChainLink | null)[] = [];
  if (x.units) {
    const total = x.units.reduce((n, u) => n + u.eff, 0);
    out.push(link("rescue", x.units.filter((u) => u.dispo === "ready").reduce((n, u) => n + u.eff, 0), total));
  }
  if (x.vehicles) {
    const sanitary = x.vehicles.filter(isSanitary);
    out.push(link("evac", sanitary.filter(isFree).length, sanitary.length));
  }
  if (x.fields) {
    const cap = x.fields.reduce((n, f) => n + f.cap, 0);
    out.push(link("field", x.fields.reduce((n, f) => n + fieldFree(f), 0), cap));
  }
  if (x.hospitals) {
    const net = networkFigures(x.hospitals);
    out.push(link("beds", net.free, net.beds, net.occupied));
    out.push(link("icu", net.icuFree, net.icu));
  }
  if (x.shelters) {
    const cap = x.shelters.reduce((n, s) => n + s.capacity, 0);
    const occ = x.shelters.reduce((n, s) => n + s.occupants, 0);
    out.push(link("shelter", cap - occ, cap));
  }
  if (x.morgues && x.records) {
    const sites = openMorgues(x.morgues);
    const present = sites.reduce((n, s) => n + presentBodies(s, x.records!), 0);
    const cap = sites.reduce((n, s) => n + s.capacity, 0);
    out.push(link("morgue", cap - present, cap));
  }
  return out.filter((l): l is ChainLink => l !== null);
}

/** Le maillon le plus chargé, s'il l'est assez pour compter ; `null` quand la chaîne est à l'aise partout. */
export function tightestLink(chain: readonly ChainLink[]): ChainLink | null {
  const worst = [...chain].sort((a, b) => b.pct - a.pct)[0];
  return worst && worst.level !== "ok" ? worst : null;
}

// --- ce qui appelle une décision -------------------------------------------------

export type Alert =
  | { kind: "hospitals_full"; severity: "crit"; n: number; names: string[] }
  | { kind: "icu_region"; severity: "crit"; n: number; names: string[] }
  | { kind: "shelter_supplies"; severity: "crit"; n: number; names: string[] }
  | { kind: "shelter_full"; severity: "crit"; n: number; names: string[] }
  | { kind: "shelter_staff"; severity: "warn"; n: number; names: string[] }
  | { kind: "morgue_full"; severity: "crit"; n: number; names: string[] }
  | { kind: "morgue_pending"; severity: "warn"; n: number }
  | { kind: "capability_gap"; severity: "warn"; n: number; capabilities: Capability[] }
  | { kind: "relief_due"; severity: "warn"; n: number }
  | { kind: "stock_critical"; severity: "crit"; n: number; names: string[] }
  | { kind: "stock_low"; severity: "warn"; n: number; names: string[] }
  | { kind: "fleet_down"; severity: "warn"; n: number; total: number };

export type AlertKind = Alert["kind"];

export interface AlertInput extends ChainInput {
  engagements: readonly EngagementView[] | null;
  people: readonly PersonCard[] | null;
  stock: readonly StockEntry[] | null;
}

const ALERT_ORDER: readonly AlertKind[] = [
  "shelter_supplies",
  "hospitals_full",
  "icu_region",
  "shelter_full",
  "morgue_full",
  "stock_critical",
  "relief_due",
  "shelter_staff",
  "capability_gap",
  "morgue_pending",
  "stock_low",
  "fleet_down",
];

/** Les points à traiter, les critiques d'abord ; rien à traiter rend une liste vide. */
export function capacityAlerts(x: AlertInput): Alert[] {
  const out: Alert[] = [];
  const named = <K extends AlertKind>(kind: K, severity: "crit" | "warn", list: readonly string[]) => {
    if (list.length > 0) out.push({ kind, severity, n: list.length, names: [...list] } as unknown as Alert);
  };
  if (x.hospitals) {
    named("hospitals_full", "crit", x.hospitals.filter((h) => hospitalLoad(h) === "saturated").sort((a, b) => b.lits - a.lits).map((h) => h.nom));
    const icu = new Map<string, { total: number; free: number }>();
    for (const h of x.hospitals) {
      if (!h.reportedAt || !h.region) continue;
      const cur = icu.get(h.region) ?? { total: 0, free: 0 };
      icu.set(h.region, { total: cur.total + h.rea, free: cur.free + (freeIcu(h) ?? 0) });
    }
    named("icu_region", "crit", [...icu].filter(([, v]) => v.total > 0 && v.free === 0).map(([region]) => region));
  }
  if (x.shelters) {
    const read = x.shelters.map((s) => ({ s, r: shelterReading(s) }));
    named("shelter_supplies", "crit", x.shelters.filter((s) => s.supplies === "critical").map((s) => s.nom));
    named("shelter_full", "crit", read.filter(({ r }) => r.occupancy === "critique").map(({ s }) => s.nom));
    named("shelter_staff", "warn", read.filter(({ s, r }) => s.occupants > 0 && r.staffing.level === "critique").map(({ s }) => s.nom));
  }
  if (x.morgues && x.records) {
    named("morgue_full", "crit", openMorgues(x.morgues).filter((s) => s.statut === "full" || (s.capacity > 0 && presentBodies(s, x.records!) >= s.capacity)).map((s) => s.nom));
    const pending = x.records.filter((r) => r.pendingReceipt).length;
    if (pending) out.push({ kind: "morgue_pending", severity: "warn", n: pending });
  }
  if (x.units && x.units.length > 0) {
    const gaps = uncovered(capabilityCoverage(x.units).rows);
    if (gaps.length) out.push({ kind: "capability_gap", severity: "warn", n: gaps.length, capabilities: gaps });
  }
  if (x.engagements) {
    const due = x.engagements.filter((e) => e.kind === "person" && e.relief).length;
    if (due) out.push({ kind: "relief_due", severity: "warn", n: due });
  }
  if (x.stock) {
    const low = x.stock.filter((s) => s.threshold > 0 && s.stock < s.threshold);
    named("stock_critical", "crit", low.filter((s) => s.stock < s.threshold / 2).map((s) => s.desig));
    named("stock_low", "warn", low.filter((s) => s.stock >= s.threshold / 2).map((s) => s.desig));
  }
  if (x.vehicles && x.vehicles.length > 0) {
    const down = x.vehicles.filter((v) => v.status === "maintenance" || v.status === "out_of_service").length;
    if (down / x.vehicles.length >= 0.2) out.push({ kind: "fleet_down", severity: "warn", n: down, total: x.vehicles.length });
  }
  const rank = (a: Alert) => (a.severity === "crit" ? 0 : 100) + ALERT_ORDER.indexOf(a.kind);
  return out.sort((a, b) => rank(a) - rank(b));
}

// --- région par région -----------------------------------------------------------

export interface RegionCapacity {
  region: string;
  bedsFree: number | null;
  /** Occupation des lits (0–100). */
  bedsPct: number | null;
  icuFree: number | null;
  icuPct: number | null;
  places: number | null;
  placesPct: number | null;
  /** Emplacements libres des morgues ouvertes. */
  bodies: number | null;
  bodiesPct: number | null;
  /** Effectif prêt à partir. */
  ready: number | null;
}

/** La région d'une unité : celle de la commune la plus proche de sa position (une unité ne la déclare pas). */
export const unitRegion = (u: Pick<Unit, "ll">, cities: readonly City[]): string | undefined => (u.ll ? nearestCity(u.ll, cities, 80)?.region : undefined);

/** Une ligne par région qui a au moins une capacité, la plus chargée en lits d'abord. */
export function regionCapacity(x: ChainInput, cities: readonly City[]): RegionCapacity[] {
  const regions = new Set<string>();
  const add = (r: string | undefined) => r && regions.add(r);
  x.hospitals?.forEach((h) => add(h.region));
  x.shelters?.forEach((s) => add(s.region));
  x.morgues?.forEach((m) => add(m.region));
  const placed = x.units?.map((u) => ({ u, region: unitRegion(u, cities) })) ?? null;
  placed?.forEach((p) => add(p.region));
  return [...regions]
    .map((region): RegionCapacity => {
      const net = x.hospitals ? networkFigures(x.hospitals.filter((h) => h.region === region)) : null;
      const shelters = x.shelters?.filter((s) => s.region === region) ?? [];
      const cap = shelters.reduce((n, s) => n + s.capacity, 0);
      const occ = shelters.reduce((n, s) => n + s.occupants, 0);
      const sites = x.morgues && x.records ? openMorgues(x.morgues).filter((m) => m.region === region) : [];
      const slots = sites.reduce((n, m) => n + m.capacity, 0);
      const bodies = sites.reduce((n, m) => n + presentBodies(m, x.records ?? []), 0);
      const ready = placed?.filter((p) => p.region === region && p.u.dispo === "ready").reduce((n, p) => n + p.u.eff, 0);
      return {
        region,
        bedsFree: net && net.beds > 0 ? net.free : null,
        bedsPct: net?.occupancy ?? null,
        icuFree: net && net.icu > 0 ? net.icuFree : null,
        icuPct: net && net.icu > 0 ? pctOf(net.icu - net.icuFree, net.icu) : null,
        places: cap > 0 ? Math.max(0, cap - occ) : null,
        placesPct: cap > 0 ? pctOf(occ, cap) : null,
        bodies: slots > 0 ? Math.max(0, slots - bodies) : null,
        bodiesPct: slots > 0 ? pctOf(bodies, slots) : null,
        ready: ready ? ready : null,
      };
    })
    .sort((a, b) => (b.bedsPct ?? -1) - (a.bedsPct ?? -1) || a.region.localeCompare(b.region, "fr"));
}

// --- qui est parti où ------------------------------------------------------------

export const holderKey = (e: Pick<EngagementView, "holderKind" | "holderId">) => `${e.holderKind}/${e.holderId}`;

/**
 * Les engagements ouverts en flux entité → opération. On compte des personnes
 * et des véhicules ; le matériel, qui se compte en articles, n'y est pas : deux
 * unités de mesure ne font pas une épaisseur.
 */
export function engagementFlows(open: readonly EngagementView[]): { links: FlowLink[]; holders: Map<string, string>; incidents: Map<string, string> } {
  const links = new Map<string, FlowLink>();
  const holders = new Map<string, string>();
  const incidents = new Map<string, string>();
  for (const e of open) {
    if (e.kind === "stock") continue;
    const from = holderKey(e);
    const to = e.incidentId || e.incidentLabel;
    holders.set(from, e.holderName);
    incidents.set(to, e.incidentLabel);
    const key = `${from}→${to}`;
    links.set(key, { from, to, value: (links.get(key)?.value ?? 0) + 1 });
  }
  return { links: [...links.values()], holders, incidents };
}
