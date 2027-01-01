// ============================================================================
// IRIS — ce que le tableau ORSEC montre, lu sur les sources réelles
//
// Le serveur tient le plan, l'organigramme, la permanence et la main courante
// (`/orsec`, ADR 0018). Le reste se lit sur les opérations, les unités, les
// hôpitaux et les abris que le compte reçoit déjà : qui conduit quoi, ce qu'il
// reste de marge, ce que chaque opération a coûté. Aucun chiffre n'est écrit ici.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { sumTolls, tollOf, type Toll } from "@/lib/casualties";
import { farActive, farState, tacticalPosts } from "@/lib/command";
import type { Plan } from "@/lib/plans";
import type { Role } from "@/lib/roles";
import { networkFigures } from "@/lib/soins";
import type { Incident, Unit } from "@/lib/types";

type Schemas = components["schemas"];
/** Le tableau tel que `/orsec` le sert : plan, organigramme, permanence, main courante. */
export type OrsecBoardView = Schemas["OrsecBoardView"];
export type OrsecPost = Schemas["OrsecPost"];
export type OrsecEntry = Schemas["OrsecEntry"];
export type OrsecEchelon = NonNullable<OrsecPost["echelon"]>;

/** Les bornes du serveur (`ORSEC_LIMITS`). */
export const ORSEC_LIMITS = { rows: 30, chars: 120, decisionMin: 3, decision: 1000 } as const;

// --- la chaîne de commandement ----------------------------------------------

/** La chaîne militaire, et celle des civils qui collaborent, de haut en bas. */
export const CHAINS = { military: ["coia", "far", "pct"], civil: ["interieur", "wali", "pco"] } as const satisfies Record<string, readonly OrsecEchelon[]>;
export type ChainKey = keyof typeof CHAINS;
export const ECHELONS: readonly OrsecEchelon[] = [...CHAINS.military, ...CHAINS.civil];

/** L'échelon où se tient une fonction de la plateforme ; aucun pour l'État-major, la Place d'Armes et les responsables. */
export function echelonOf(role: Role): OrsecEchelon | undefined {
  return ECHELONS.find((e) => role === e || role.startsWith(`${e}_`));
}

export interface ChainFigures {
  /** Opérations ouvertes. */
  open: number;
  /** Le Ministère de l'Intérieur a demandé le dispositif, aucun PC FAR n'est activé. */
  awaiting: number;
  far: number;
  /** PC FAR dont la fin est proposée au COIA. */
  ending: number;
  /** PC tactiques installés. */
  posts: number;
  /** PC FAR qui conduisent sans PC tactique sur le terrain. */
  noPost: number;
  /** Clôtures proposées, à valider. */
  closures: number;
  /** Régions où une opération est ouverte. */
  regions: number;
  /** Opérations que les civils conduisent : aucun PC FAR en place. */
  civil: number;
}

export function chainFigures(incidents: readonly Pick<Incident, "st" | "archived" | "region" | "command" | "closure">[]): ChainFigures {
  const open = incidents.filter((i) => i.st !== "closed" && !i.archived);
  const led = open.filter(farActive);
  return {
    open: open.length,
    awaiting: open.filter((i) => farState(i) === "requested").length,
    far: led.length,
    ending: led.filter((i) => farState(i) === "end_proposed").length,
    posts: led.reduce((n, i) => n + tacticalPosts(i).length, 0),
    noPost: led.filter((i) => tacticalPosts(i).length === 0).length,
    closures: open.filter((i) => i.closure?.proposed).length,
    regions: new Set(open.map((i) => i.region)).size,
    civil: open.length - led.length,
  };
}

// --- la marge des moyens ----------------------------------------------------

export type MarginKey = "units" | "people" | "beds" | "icu" | "shelters";

/** Un moyen : ce qui est pris, ce qui reste, et la part prise. */
export interface Margin {
  key: MarginKey;
  used: number;
  total: number;
  left: number;
  pct: number;
}

/**
 * Ce qui reste de marge, du moyen le plus tendu au plus libre. Un moyen que
 * personne n'a déclaré ne figure pas : un hôpital muet n'est pas un hôpital vide.
 */
export function margins(src: {
  units: readonly Pick<Unit, "dispo" | "eff">[];
  hospitals: Parameters<typeof networkFigures>[0];
  shelters: readonly { capacity: number; occupants: number }[];
}): Margin[] {
  const ready = src.units.filter((u) => u.dispo === "ready");
  const people = (list: readonly Pick<Unit, "eff">[]) => list.reduce((n, u) => n + Math.max(0, u.eff ?? 0), 0);
  const beds = networkFigures(src.hospitals);
  const places = src.shelters.reduce((n, s) => n + Math.max(0, s.capacity), 0);
  const housed = src.shelters.reduce((n, s) => n + Math.max(0, s.occupants), 0);
  const rows: Omit<Margin, "pct">[] = [
    { key: "units", used: src.units.length - ready.length, total: src.units.length, left: ready.length },
    { key: "people", used: people(src.units) - people(ready), total: people(src.units), left: people(ready) },
    // Un lit réservé pour un blessé en route n'est pas occupé, et n'est plus libre.
    { key: "beds", used: beds.occupied, total: beds.beds, left: beds.free },
    { key: "icu", used: beds.icu - beds.icuFree, total: beds.icu, left: beds.icuFree },
    { key: "shelters", used: housed, total: places, left: Math.max(0, places - housed) },
  ];
  return rows
    .filter((r) => r.total > 0)
    .map((r) => ({ ...r, pct: Math.round((100 * r.used) / r.total) }))
    .sort((a, b) => b.pct - a.pct);
}

// --- le bilan par opération -------------------------------------------------

export interface TollRow {
  id: string;
  title: string;
  toll: Toll;
}

/** Les opérations qui ont fait des victimes, la plus lourde d'abord, et leur somme. Les archivées n'y sont plus. */
export function tollRows(incidents: readonly Pick<Incident, "id" | "titre" | "type" | "archived" | "casualties">[]): { rows: TollRow[]; total: Toll } {
  const list = incidents.filter((i) => !i.archived);
  return {
    rows: list
      .map((i) => ({ id: i.id, title: i.titre, toll: tollOf(i.type, i.casualties) }))
      .filter((r) => r.toll.total > 0)
      .sort((a, b) => b.toll.total - a.toll.total),
    total: sumTolls(list),
  };
}

// --- la main courante -------------------------------------------------------

/** Ce que l'on relit : tout, les décisions, ou ce que les plans ont fait. */
export const JOURNAL_FILTERS = ["all", "decision", "plan"] as const;
export type JournalFilter = (typeof JOURNAL_FILTERS)[number];

export function inFilter(e: Pick<OrsecEntry, "kind">, f: JournalFilter): boolean {
  return f === "all" || (e.kind === "decision") === (f === "decision");
}

/** Les entrées par jour local, dans l'ordre reçu : la plus récente d'abord. */
export function byDay(entries: readonly OrsecEntry[]): { day: string; at: string; entries: OrsecEntry[] }[] {
  const days: { day: string; at: string; entries: OrsecEntry[] }[] = [];
  for (const e of entries) {
    const day = new Date(e.at).toLocaleDateString("en-CA");
    const last = days[days.length - 1];
    if (last?.day === day) last.entries.push(e);
    else days.push({ day, at: e.at, entries: [e] });
  }
  return days;
}

/** Le plan du registre qu'une entrée nomme (« PL-014 · Plan : action »), et l'action quand c'en est une. */
export function entryPlan(e: Pick<OrsecEntry, "kind" | "text">, plans: readonly Pick<Plan, "id" | "name">[]): { id: string | null; name: string; action: string } {
  const id = /^(PL-\d+) · /.exec(e.text)?.[1] ?? null;
  const rest = id ? e.text.slice(id.length + 3) : e.text;
  if (e.kind !== "plan_action" && e.kind !== "plan_action_undone") return { id, name: rest, action: "" };
  // Un nom de plan peut porter un deux-points : le registre, quand on le lit, dit où il s'arrête.
  const known = plans.find((p) => p.id === id)?.name;
  const at = known && rest.startsWith(`${known} : `) ? known.length : rest.indexOf(" : ");
  return at < 0 ? { id, name: rest, action: "" } : { id, name: rest.slice(0, at), action: rest.slice(at + 3) };
}

// --- la saisie d'une liste de fonctions -------------------------------------

export interface PostRow {
  /** Clé stable, y compris pour une ligne pas encore enregistrée. */
  key: string;
  id?: string;
  role: string;
  name: string;
  echelon: OrsecEchelon | "";
}

export function rowsOf(posts: readonly OrsecPost[]): PostRow[] {
  return posts.map((p) => ({ key: p.id, id: p.id, role: p.role, name: p.name, echelon: p.echelon ?? "" }));
}

/** Ce qu'on envoie : bords nettoyés, lignes vides écartées. Une ligne à moitié remplie rend `null`. */
export function bodyOf(rows: readonly PostRow[], chain: boolean): { id?: string; role: string; name: string; echelon?: OrsecEchelon }[] | null {
  const filled = rows.map((r) => ({ ...r, role: r.role.trim(), name: r.name.trim() })).filter((r) => r.role || r.name);
  if (filled.some((r) => !r.role || !r.name)) return null;
  return filled.map((r) => ({ ...(r.id ? { id: r.id } : {}), role: r.role, name: r.name, ...(chain && r.echelon ? { echelon: r.echelon } : {}) }));
}
