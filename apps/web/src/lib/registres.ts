// ============================================================================
// IRIS — recherches du personnel et des moyens, registre des engagements :
// types du contrat et lectures pures (ADR 0032)
//
// Les recherches sont servies entières (`/directory/people`,
// `/directory/means`) : chercher, suggérer, filtrer, compter et proposer une
// relève se font ici, sans aller-retour. Les règles qui comptent (incident
// ouvert, ressource libre, stock suffisant, tout le lot ou rien) sont celles
// du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { AssignBody, HolderKind, ReleaseBody } from "@/lib/api-client";
import { fold, type MemberStatus, type PersonCategory, type VehicleKind, type VehicleStatus } from "@/lib/roster";

type Schemas = components["schemas"];

export type PeopleDirectoryView = Schemas["PeopleDirectoryView"];
export type MeansDirectoryView = Schemas["MeansDirectoryView"];
export type PersonProfileView = Schemas["PersonProfileView"];
export type VehicleProfileView = Schemas["VehicleProfileView"];
export type EngagementsBoardView = Schemas["EngagementsBoardView"];
export type EngagementView = Schemas["EngagementView"];
export type PersonCard = Schemas["PersonCard"];
export type VehicleCard = Schemas["VehicleCard"];
export type StockEntry = Schemas["StockEntry"];
export type CardEvent = Schemas["CardEvent"];
export type IncidentFacts = Schemas["IncidentFacts"];
export type HolderFacts = Schemas["HolderFacts"];
export type EngagementKind = EngagementView["kind"];
export type { AssignBody, ReleaseBody };

/** Bornes du serveur (`ENGAGEMENT_LIMITS`). */
export const ENGAGEMENT_LIMITS = { batch: 40, mission: 120, note: 200 } as const;

/** Retours possibles d'une personne et d'un véhicule libérés (ceux du serveur). */
export const PERSON_BACK = ["available", "rest"] as const;
export const VEHICLE_BACK = ["available", "maintenance"] as const;

// --- personnes ------------------------------------------------------------------

/** Une personne est libre : disponible et sans engagement en cours. */
export const isFree = (p: { status: string; engagement: unknown }) => p.status === "available" && !p.engagement;

/** Ce qu'une recherche de personne lit, d'un seul tenant. */
export const personText = (p: PersonCard) =>
  fold(`${p.matricule} ${p.grade} ${p.nom} ${p.fonction} ${p.spec} ${p.skills.join(" ")} ${p.holderName} ${p.holderCity}`);

export interface PeopleFilter {
  q: string;
  category: PersonCategory | "all";
  holderKind: HolderKind | "all";
  /** `free` : disponibles et non engagées ; `engaged` : engagées sur un incident. */
  status: MemberStatus | "free" | "engaged" | "all";
  /** Une entité précise (`kind:id`), ou toutes. */
  holder: string | "all";
}

export const NO_PEOPLE_FILTER: PeopleFilter = { q: "", category: "all", holderKind: "all", status: "all", holder: "all" };

/** Les mots du motif doivent tous se retrouver (« réa marrakech » trouve le réanimateur de Marrakech). */
function matches(text: string, q: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return words.every((w) => text.includes(w));
}

export function filterPeople(people: readonly PersonCard[], f: PeopleFilter): PersonCard[] {
  return people.filter(
    (p) =>
      (f.category === "all" || p.category === f.category) &&
      (f.holderKind === "all" || p.holderKind === f.holderKind) &&
      (f.holder === "all" || `${p.holderKind}:${p.holderId}` === f.holder) &&
      (f.status === "all" || (f.status === "free" ? isFree(p) : f.status === "engaged" ? !!p.engagement : p.status === f.status)) &&
      (!f.q.trim() || matches(personText(p), f.q)),
  );
}

/** Une suggestion de la saisie semi-automatique : ce qu'elle complète et combien de fiches elle trouve. */
export interface Suggestion {
  kind: "name" | "spec" | "skill" | "fonction" | "holder" | "plate" | "model" | "item" | "cat";
  value: string;
  count: number;
}

const SUGGEST_MAX = 8;

/**
 * Les suggestions pour un début de saisie : noms, spécialités, compétences,
 * fonctions et entités qui commencent par le motif (ou en contiennent un
 * mot), les plus fréquentes d'abord. Rien sous deux lettres.
 */
export function suggestPeople(people: readonly PersonCard[], q: string): Suggestion[] {
  const motif = fold(q.trim());
  if (motif.length < 2) return [];
  const tally = new Map<string, Suggestion>();
  const add = (kind: Suggestion["kind"], value: string) => {
    if (!value) return;
    const v = fold(value);
    if (!(v.startsWith(motif) || v.split(/[\s'’-]+/).some((w) => w.startsWith(motif)))) return;
    const key = `${kind}:${v}`;
    const cur = tally.get(key);
    if (cur) cur.count += 1;
    else tally.set(key, { kind, value, count: 1 });
  };
  for (const p of people) {
    add("name", p.nom);
    add("spec", p.spec);
    add("fonction", p.fonction);
    for (const s of p.skills) add("skill", s);
    add("holder", p.holderName);
  }
  const order: Suggestion["kind"][] = ["spec", "skill", "fonction", "name", "holder"];
  return [...tally.values()]
    .sort((a, b) => b.count - a.count || order.indexOf(a.kind) - order.indexOf(b.kind) || a.value.localeCompare(b.value, "fr"))
    .slice(0, SUGGEST_MAX);
}

/** Combien de personnes par valeur d'une clé, dans l'ordre donné. */
export function tallyBy<K extends string, T>(rows: readonly T[], key: (r: T) => K, order: readonly K[]): { key: K; n: number }[] {
  const n = new Map<K, number>(order.map((k) => [k, 0]));
  for (const r of rows) n.set(key(r), (n.get(key(r)) ?? 0) + 1);
  return order.map((k) => ({ key: k, n: n.get(k) ?? 0 }));
}

/** Pour chaque catégorie : libres, engagées, autres (repos, indisponibles, déployées hors plateforme). */
export function availabilityByCategory(people: readonly PersonCard[], order: readonly PersonCategory[]) {
  return order
    .map((category) => {
      const rows = people.filter((p) => p.category === category);
      const free = rows.filter(isFree).length;
      const engaged = rows.filter((p) => p.engagement).length;
      return { category, total: rows.length, free, engaged, other: rows.length - free - engaged };
    })
    .filter((r) => r.total > 0);
}

/** Les engagements ouverts groupés par incident, le plus chargé d'abord. */
export function byIncident(open: readonly EngagementView[]): { incidentId: string; label: string; people: number; vehicles: number; stock: number; total: number }[] {
  const groups = new Map<string, { incidentId: string; label: string; people: number; vehicles: number; stock: number; total: number }>();
  for (const e of open) {
    const key = e.incidentId || e.incidentLabel;
    const g = groups.get(key) ?? { incidentId: e.incidentId, label: e.incidentLabel, people: 0, vehicles: 0, stock: 0, total: 0 };
    if (e.kind === "person") g.people += 1;
    else if (e.kind === "vehicle") g.vehicles += 1;
    else g.stock += e.qty;
    g.total += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "fr"));
}

/**
 * Qui peut relever une personne engagée depuis trop longtemps : des personnes
 * LIBRES de même spécialité (à défaut, de même catégorie), de la même nature
 * d'entité d'abord, de la même entité en tête.
 */
export function reliefCandidates(engaged: PersonCard, people: readonly PersonCard[], max = 3): PersonCard[] {
  const spec = fold(engaged.spec);
  const free = people.filter((p) => p.id !== engaged.id && isFree(p));
  const sameSpec = spec ? free.filter((p) => fold(p.spec) === spec) : [];
  const pool = sameSpec.length > 0 ? sameSpec : free.filter((p) => p.category === engaged.category);
  const rank = (p: PersonCard) => (p.holderId === engaged.holderId ? 0 : p.holderKind === engaged.holderKind ? 1 : 2);
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.nom.localeCompare(b.nom, "fr")).slice(0, max);
}

/**
 * Compétences rares : celles que moins de `threshold` personnes LIBRES
 * détiennent alors que la station en compte au moins une — ce qu'il faut
 * ménager avant d'engager.
 */
export function scarceSkills(people: readonly PersonCard[], threshold = 2, max = 8): { skill: string; free: number; total: number }[] {
  const all = new Map<string, { skill: string; free: number; total: number }>();
  for (const p of people) {
    for (const s of p.skills) {
      const k = fold(s);
      const cur = all.get(k) ?? { skill: s, free: 0, total: 0 };
      cur.total += 1;
      if (isFree(p)) cur.free += 1;
      all.set(k, cur);
    }
  }
  return [...all.values()]
    .filter((x) => x.free < threshold)
    .sort((a, b) => a.free - b.free || b.total - a.total || a.skill.localeCompare(b.skill, "fr"))
    .slice(0, max);
}

// --- moyens -----------------------------------------------------------------------

export interface MeansFilter {
  q: string;
  kind: VehicleKind | "all";
  holderKind: HolderKind | "all";
  status: VehicleStatus | "free" | "all";
}

export const NO_MEANS_FILTER: MeansFilter = { q: "", kind: "all", holderKind: "all", status: "all" };

export const vehicleText = (v: VehicleCard) => fold(`${v.plate} ${v.model} ${v.note} ${v.holderName} ${v.holderCity}`);
export const stockText = (s: StockEntry) => fold(`${s.id} ${s.desig} ${s.cat} ${s.unitName}`);

export function filterVehicleCards(vehicles: readonly VehicleCard[], f: MeansFilter): VehicleCard[] {
  return vehicles.filter(
    (v) =>
      (f.kind === "all" || v.kind === f.kind) &&
      (f.holderKind === "all" || v.holderKind === f.holderKind) &&
      (f.status === "all" || (f.status === "free" ? isFree(v) : v.status === f.status)) &&
      (!f.q.trim() || matches(vehicleText(v), f.q)),
  );
}

export function filterStock(stock: readonly StockEntry[], q: string): StockEntry[] {
  return q.trim() ? stock.filter((s) => matches(stockText(s), q)) : [...stock];
}

/** Suggestions pour la recherche des moyens : immatriculations, modèles, articles, catégories d'article, entités. */
export function suggestMeans(vehicles: readonly VehicleCard[], stock: readonly StockEntry[], q: string): Suggestion[] {
  const motif = fold(q.trim());
  if (motif.length < 2) return [];
  const tally = new Map<string, Suggestion>();
  const add = (kind: Suggestion["kind"], value: string) => {
    if (!value) return;
    const v = fold(value);
    if (!(v.startsWith(motif) || v.split(/[\s'’-]+/).some((w) => w.startsWith(motif)))) return;
    const key = `${kind}:${v}`;
    const cur = tally.get(key);
    if (cur) cur.count += 1;
    else tally.set(key, { kind, value, count: 1 });
  };
  for (const v of vehicles) {
    add("plate", v.plate);
    add("model", v.model);
    add("holder", v.holderName);
  }
  for (const s of stock) {
    add("item", s.desig);
    add("cat", s.cat);
    add("holder", s.unitName);
  }
  return [...tally.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "fr")).slice(0, SUGGEST_MAX);
}

/** Ce qu'on peut encore sortir d'un article : son stock (le matériel engagé en est déjà sorti). */
export const stockFree = (s: StockEntry) => Math.max(0, s.stock);

// --- lot à engager ---------------------------------------------------------------

/** Une ressource choisie pour un engagement. */
export interface Pick {
  kind: EngagementKind;
  id: string;
  /** Ce que l'écran en dit : nom, immatriculation, désignation. */
  label: string;
  /** Sous-titre : spécialité, modèle, catégorie. */
  detail: string;
  holderName: string;
  /** Matériel : la quantité qui part, et le stock pour la borner. */
  qty?: number;
  max?: number;
}

export const pickOfPerson = (p: PersonCard): Pick => ({
  kind: "person",
  id: p.id,
  label: [p.grade, p.nom].filter(Boolean).join(" "),
  detail: [p.fonction, p.spec].filter(Boolean).join(" · "),
  holderName: p.holderName,
});

export const pickOfVehicle = (v: VehicleCard): Pick => ({ kind: "vehicle", id: v.id, label: v.plate, detail: v.model, holderName: v.holderName });

export const pickOfStock = (s: StockEntry, qty = 1): Pick => ({ kind: "stock", id: s.id, label: s.desig, detail: s.cat, holderName: s.unitName, qty, max: stockFree(s) });

/** Le corps d'un engagement : la mission nettoyée, les quantités du matériel seulement. */
export function assignBody(incidentId: string, mission: string, picks: readonly Pick[]): AssignBody {
  const body: AssignBody = {
    incidentId,
    items: picks.map((p) => (p.kind === "stock" ? { kind: p.kind, id: p.id, qty: Math.max(1, Math.floor(p.qty ?? 1)) } : { kind: p.kind, id: p.id })),
  };
  const m = mission.trim().replace(/\s+/g, " ");
  if (m) body.mission = m.slice(0, ENGAGEMENT_LIMITS.mission);
  return body;
}

/** Pourquoi le lot ne peut pas partir : vide, trop gros, sans incident, une quantité hors stock. */
export function assignProblem(incidentId: string, picks: readonly Pick[]): "empty" | "batch" | "incident" | "qty" | null {
  if (picks.length === 0) return "empty";
  if (picks.length > ENGAGEMENT_LIMITS.batch) return "batch";
  if (!incidentId) return "incident";
  if (picks.some((p) => p.kind === "stock" && (!p.qty || p.qty < 1 || (p.max !== undefined && p.qty > p.max)))) return "qty";
  return null;
}

/** Durée lisible d'un engagement : « 3 h », « 2 j 4 h ». */
export function hoursLabel(hours: number, units: { h: string; d: string }): string {
  if (hours < 24) return `${hours} ${units.h}`;
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  return h ? `${d} ${units.d} ${h} ${units.h}` : `${d} ${units.d}`;
}

// --- libération ---------------------------------------------------------------

/** Un engagement à libérer, tel que l'écran le montre. */
export interface ReleaseTarget {
  /** `AF-n`. */
  id: string;
  kind: EngagementKind;
  label: string;
  detail: string;
  incidentLabel: string;
  /** Matériel engagé (1 pour une personne ou un véhicule). */
  qty: number;
}

export const releaseTargetOf = (e: EngagementView): ReleaseTarget => ({
  id: e.id,
  kind: e.kind,
  label: e.label,
  detail: e.detail,
  incidentLabel: e.incidentLabel,
  qty: e.qty,
});

/** Au retour : la disponibilité (personne), l'état (véhicule), la quantité rentrée (matériel). */
export type ReleaseBack = NonNullable<ReleaseBody["items"][number]["back"]>;
export interface ReleaseChoice {
  back?: ReleaseBack;
  returned?: number;
}

/** Ce que l'écran propose par défaut : disponible, et tout le matériel rentré. */
export const defaultReleaseChoice = (t: ReleaseTarget): ReleaseChoice =>
  t.kind === "stock" ? { returned: t.qty } : { back: "available" };

/** Le corps d'une libération ; la quantité rentrée bornée à ce qui est parti. */
export function releaseBody(targets: readonly ReleaseTarget[], choices: Readonly<Record<string, ReleaseChoice>>, note: string): ReleaseBody {
  const items = targets.map((t): ReleaseBody["items"][number] => {
    const c = choices[t.id] ?? defaultReleaseChoice(t);
    if (t.kind === "stock") return { id: t.id, returned: Math.min(t.qty, Math.max(0, Math.floor(c.returned ?? t.qty))) };
    return c.back ? { id: t.id, back: c.back } : { id: t.id };
  });
  const body: ReleaseBody = { items };
  const n = note.trim().replace(/\s+/g, " ");
  if (n) body.note = n.slice(0, ENGAGEMENT_LIMITS.note);
  return body;
}
