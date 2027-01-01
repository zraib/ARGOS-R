// ============================================================================
// IRIS — le poste d'un responsable : ce qui l'attend, ce qu'il peut demander
//
// Règles pures (ADR 0043). Le poste d'un responsable est la fiche de son
// entité, précédée de « Aujourd'hui » : les ordres reçus, puis une liste
// courte de ce qui demande un geste. Cette liste se calcule ici, des chiffres
// que la fiche lit déjà ; chaque ligne mène au volet où le geste se fait, ou
// ouvre directement sa fenêtre. Une ligne sans geste possible n'y figure pas.
// ============================================================================

import { fieldFree } from "@/lib/field-hospitals";
import type { ResponsibilityKind } from "@/lib/roles";
import type { QueueKind } from "@/lib/data/dispatch";
import type { DviStatus } from "@/lib/types";

export type PosteKind = ResponsibilityKind;

/** Les gestes qu'une ligne ouvre sans changer de volet. */
export type PosteAct = "edit" | "sitrep" | "request";

/** Les volets ajoutés à la fiche quand elle est le poste de son responsable. */
export const POSTE_TABS = { today: "jour", requests: "demandes", reports: "rendus", arrivals: "arrivees", entry: "tri", stock: "stock" } as const;

export type TodoKey =
  | "beds_asked" | "wounded_coming" | "entry_waiting"
  | "sitrep_never" | "sitrep_late" | "request_refused" | "request_received"
  | "figures_never" | "figures_old" | "beds_full" | "icu_full" | "wards_full" | "transfers_waiting" | "bodies_entrust"
  | "field_old" | "field_full" | "field_tight" | "field_closed" | "specialty_none"
  | "supplies_low" | "supplies_critical" | "shelter_full" | "shelter_needs" | "census_gap" | "families_receive" | "families_expected"
  | "bodies_receive" | "bodies_identify" | "bodies_sample" | "bodies_transfer" | "bodies_release" | "morgue_full" | "morgue_tight"
  | "readiness_low" | "named_low" | "vehicles_down" | "stock_low" | "stock_oos" | "stock_out" | "stock_receive" | "stock_return" | "relief_due" | "orders_open" | "orders_late"
  | "shelter_op_closed" | "field_op_closed" | "morgue_op_closed";

export interface Todo {
  key: TodoKey;
  /** `crit` : maintenant ; `warn` : aujourd'hui ; `info` : à suivre. */
  signal: "crit" | "warn" | "info";
  /** Les chiffres de la phrase ; `pct` est un pourcentage. */
  vars?: Record<string, string | number>;
  /** Le volet où le geste se fait. */
  tab?: string;
  /** Ou la fenêtre qui s'ouvre. */
  act?: PosteAct;
}

const RANK: Record<Todo["signal"], number> = { crit: 0, warn: 1, info: 2 };

/** Le plus pressant d'abord ; à égalité, l'ordre d'écriture. */
export function sortTodos(todos: readonly Todo[]): Todo[] {
  return todos.map((t, i) => ({ t, i })).sort((a, b) => RANK[a.t.signal] - RANK[b.t.signal] || a.i - b.i).map(({ t }) => t);
}

const hoursSince = (iso: string | undefined | null, now: number): number | null => {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isNaN(at) ? null : Math.max(0, (now - at) / 3_600_000);
};

// --- l'opération servie est close --------------------------------------------

/** Un site survit à l'opération qu'il servait : son responsable le ferme, ou le rattache à une autre (ADR 0061). */
const OP_CLOSED: Partial<Record<PosteKind, Todo>> = {
  shelter: { key: "shelter_op_closed", signal: "info", act: "edit" },
  field_hospital: { key: "field_op_closed", signal: "info", act: "edit" },
  morgue: { key: "morgue_op_closed", signal: "info", tab: "bodies" },
};

export function closedTodos(kind: PosteKind | undefined, served: readonly string[], incidents: readonly { id: string; st: string }[]): Todo[] {
  const todo = kind && OP_CLOSED[kind];
  return todo ? incidents.filter((i) => i.st === "closed" && served.includes(i.id)).map((i) => ({ ...todo, vars: { id: i.id } })) : [];
}

// --- ce que toute entité doit ----------------------------------------------

/** Le compte rendu attendu : `lastAt` absent, jamais rendu. */
export function sitrepTodos(late: { lastAt: string | null; overdueMin: number } | undefined): Todo[] {
  if (!late) return [];
  if (late.lastAt === null || late.overdueMin < 0) return [{ key: "sitrep_never", signal: "warn", act: "sitrep" }];
  return [{ key: "sitrep_late", signal: "crit", vars: { h: Math.max(1, Math.round(late.overdueMin / 60)) }, act: "sitrep" }];
}

/** Au-delà, un refus n'est plus une nouvelle. */
export const REFUSED_HOURS = 24;

/** Les demandes refusées depuis peu, à refaire autrement ; pas celles que l'entité a retirées elle-même. */
export function refusedTodos(requests: readonly { status: string; label: string; updatedAt: string; by: string; history: readonly { kind: string; by: string }[] }[], now: number): Todo[] {
  return requests
    .filter((r) => r.status === "cancelled" && r.history.some((e) => e.kind === "cancelled" && e.by !== r.by) && (hoursSince(r.updatedAt, now) ?? 99) <= REFUSED_HOURS)
    .map((r) => ({ key: "request_refused", signal: "warn", vars: { label: r.label }, tab: POSTE_TABS.requests }));
}

/** Ce qu'un hôpital de campagne attend de son hôpital de rattachement, le plus urgent d'abord (l'ordre du serveur). */
export function receivedTodos(received: readonly { canAnswer: boolean; label: string; urgency: string }[]): Todo[] {
  return received.filter((r) => r.canAnswer).map((r) => ({ key: "request_received", signal: r.urgency === "urgent" ? "crit" : "warn", vars: { label: r.label }, tab: POSTE_TABS.requests }));
}

/** Les blessés annoncés vers un établissement : un lit demandé retient un départ, un départ annonce une arrivée. */
export function arrivalTodos(a: { asked: readonly unknown[]; coming: readonly unknown[] } | null): Todo[] {
  if (!a) return [];
  const out: Todo[] = [];
  if (a.asked.length > 0) out.push({ key: "beds_asked", signal: "crit", vars: { n: a.asked.length }, tab: POSTE_TABS.arrivals });
  if (a.coming.length > 0) out.push({ key: "wounded_coming", signal: "warn", vars: { n: a.coming.length }, tab: POSTE_TABS.arrivals });
  return out;
}

/** À l'entrée d'un hôpital de campagne : triés, ni admis, ni lit demandé ailleurs. */
export function entryTodos(victims: readonly { stage: string; color: string; bed?: unknown }[]): Todo[] {
  const n = victims.filter((v) => v.stage === "site" && v.color !== "black" && !v.bed).length;
  return n > 0 ? [{ key: "entry_waiting", signal: "warn", vars: { n }, tab: POSTE_TABS.entry }] : [];
}

/** Ses morts : ceux qui n'ont pas de morgue, puis ceux qu'elle n'a pas encore reçus (ADR 0070). */
export function bodyTodos({ waiting, leaving }: { waiting: readonly unknown[]; leaving: readonly unknown[] }): Todo[] {
  const out: Todo[] = [];
  if (waiting.length > 0) out.push({ key: "bodies_entrust", signal: "warn", vars: { n: waiting.length }, tab: "morgue" });
  if (leaving.length > 0) out.push({ key: "transfers_waiting", signal: "info", vars: { n: leaving.length }, tab: "morgue" });
  return out;
}

// --- hôpital -----------------------------------------------------------------

/** Des chiffres plus vieux qu'une journée ne disent plus où envoyer un blessé. */
export const FIGURES_HOURS = 24;
const FULL = 92;
const TIGHT = 75;

export function hospitalTodos(
  h: { lits: number; occ: number; rea: number; reaOcc: number; reportedAt?: string },
  wards: readonly { statut: string }[],
  deaths: Parameters<typeof bodyTodos>[0],
  now: number,
): Todo[] {
  const out: Todo[] = [];
  const age = hoursSince(h.reportedAt, now);
  if (age === null) out.push({ key: "figures_never", signal: "warn", act: "edit" });
  else {
    if (age >= FIGURES_HOURS) out.push({ key: "figures_old", signal: "warn", vars: { h: Math.round(age) }, act: "edit" });
    const pct = h.lits > 0 ? Math.round((h.occ / h.lits) * 100) : 0;
    if (pct >= FULL) out.push({ key: "beds_full", signal: "crit", vars: { pct }, act: "request" });
    if (h.rea > 0 && h.reaOcc >= h.rea) out.push({ key: "icu_full", signal: "crit", vars: { n: h.rea }, act: "request" });
  }
  const pleins = wards.filter((w) => w.statut === "saturated").length;
  if (pleins > 0) out.push({ key: "wards_full", signal: "warn", vars: { n: pleins }, tab: "beds" });
  out.push(...bodyTodos(deaths));
  return out;
}

// --- hôpital de campagne -------------------------------------------------------

/** L'occupation d'un hôpital de campagne change vite : au-delà d'une demi-journée, elle est à redire. */
export const FIELD_REPORT_HOURS = 12;

export function fieldTodos(f: { statut: string; cap: number; occ: number; reserved?: number; reportedAt: string; specialties: readonly string[] }, now: number): Todo[] {
  if (f.statut === "closed") return [{ key: "field_closed", signal: "info", act: "edit" }];
  const out: Todo[] = [];
  const age = hoursSince(f.reportedAt, now) ?? 0;
  if (age >= FIELD_REPORT_HOURS) out.push({ key: "field_old", signal: "warn", vars: { h: Math.round(age) }, tab: "sit" });
  const pct = f.cap > 0 ? Math.round((f.occ / f.cap) * 100) : 0;
  if (f.cap > 0 && f.occ >= f.cap) out.push({ key: "field_full", signal: "crit", act: "request" });
  else if (pct >= TIGHT) out.push({ key: "field_tight", signal: "warn", vars: { pct, n: fieldFree(f) }, act: "request" });
  if (f.specialties.length === 0) out.push({ key: "specialty_none", signal: "info", act: "edit" });
  return out;
}

// --- abri ----------------------------------------------------------------------

export function shelterTodos(s: {
  capacity: number; occupants: number; supplies: string; needItems?: readonly string[]; needs?: string;
  adults: number; children: number; elderly: number;
}, announced = 0, expected = 0): Todo[] {
  const out: Todo[] = [];
  if (expected > 0) out.push({ key: "families_expected", signal: "warn", vars: { n: expected }, tab: "fam" });
  if (announced > 0) out.push({ key: "families_receive", signal: "warn", vars: { n: announced }, tab: "fam" });
  if (s.supplies === "critical") out.push({ key: "supplies_critical", signal: "crit", act: "request" });
  else if (s.supplies === "low") out.push({ key: "supplies_low", signal: "warn", act: "request" });
  const pct = s.capacity > 0 ? Math.round((s.occupants / s.capacity) * 100) : 0;
  if (pct >= FULL) out.push({ key: "shelter_full", signal: "crit", vars: { pct, n: Math.max(0, s.capacity - s.occupants) }, act: "request" });
  const besoins = s.needItems?.length ?? 0;
  if (besoins > 0) out.push({ key: "shelter_needs", signal: "warn", vars: { n: besoins }, act: "request" });
  const compte = s.adults + s.children + s.elderly;
  if (s.occupants > 0 && compte !== s.occupants) out.push({ key: "census_gap", signal: "info", vars: { a: compte, b: s.occupants }, act: "edit" });
  return out;
}

// --- morgues -----------------------------------------------------------------------

/** Une morgue mobile reçoit, prélève et transfère ; l'identification et la remise aux familles reviennent à une morgue fixe. */
export function morgueTodos(
  site: { capacity: number },
  records: readonly { status: DviStatus; pendingReceipt?: boolean; samples: readonly string[] }[],
  mobile: boolean,
): Todo[] {
  const out: Todo[] = [];
  const attendus = records.filter((r) => r.pendingReceipt).length;
  const presents = records.filter((r) => !r.pendingReceipt && r.status !== "released");
  const tab = "bodies";
  if (attendus > 0) out.push({ key: "bodies_receive", signal: "crit", vars: { n: attendus }, tab });
  if (site.capacity > 0 && presents.length >= site.capacity) out.push({ key: "morgue_full", signal: "crit", act: "request" });
  else if (site.capacity > 0 && (presents.length / site.capacity) * 100 >= 90) out.push({ key: "morgue_tight", signal: "warn", vars: { n: site.capacity - presents.length }, act: "request" });
  if (mobile) {
    const sans = presents.filter((r) => r.samples.length === 0).length;
    if (sans > 0) out.push({ key: "bodies_sample", signal: "warn", vars: { n: sans }, tab });
    const prets = presents.length - sans;
    if (prets > 0) out.push({ key: "bodies_transfer", signal: "info", vars: { n: prets }, tab });
    return out;
  }
  const aIdentifier = presents.filter((r) => r.status === "unidentified" || r.status === "in_progress").length;
  if (aIdentifier > 0) out.push({ key: "bodies_identify", signal: "warn", vars: { n: aIdentifier }, tab });
  const aRemettre = presents.filter((r) => r.status === "identified").length;
  if (aRemettre > 0) out.push({ key: "bodies_release", signal: "info", vars: { n: aRemettre }, tab });
  return out;
}

// --- unité ---------------------------------------------------------------------------

/** Sous ce seuil de préparation, une unité demande ce qui lui manque. */
const READY = 60;

/** Les bons de travail que l'unité a à faire, et ceux dont l'heure est passée. */
export interface OrdersSeen {
  open: number;
  late: number;
}

/** En retard, ils le disent ; sinon ils rappellent qu'ils attendent. */
function orderTodos({ open, late }: OrdersSeen): Todo[] {
  if (late > 0) return [{ key: "orders_late", signal: "crit", vars: { n: late }, tab: "orders" }];
  return open > 0 ? [{ key: "orders_open", signal: "info", vars: { n: open }, tab: "orders" }] : [];
}

export function unitTodos(
  u: { readiness: number; eff: number },
  seen: { named: number | null; vehiclesDown: number; stockLow: number; reliefs: number; orders: OrdersSeen },
): Todo[] {
  const out: Todo[] = [];
  if (seen.reliefs > 0) out.push({ key: "relief_due", signal: "crit", vars: { n: seen.reliefs }, tab: "eng" });
  out.push(...orderTodos(seen.orders));
  if (u.readiness < READY) out.push({ key: "readiness_low", signal: "warn", vars: { pct: u.readiness }, act: "request" });
  if (seen.vehiclesDown > 0) out.push({ key: "vehicles_down", signal: "warn", vars: { n: seen.vehiclesDown }, tab: "veh" });
  if (seen.stockLow > 0) out.push({ key: "stock_low", signal: "warn", vars: { n: seen.stockLow }, tab: "equip" });
  if (seen.named !== null && u.eff > 0 && (seen.named / u.eff) * 100 < 25) out.push({ key: "named_low", signal: "info", vars: { a: seen.named, b: u.eff }, tab: "pers" });
  return out;
}

// --- parc d'équipement ----------------------------------------------------------------

export function parkTodos(
  items: readonly { stock: number; threshold: number; cond: string }[],
  seen: { vehiclesDown: number; reliefs: number; orders: OrdersSeen },
): Todo[] {
  const out: Todo[] = [];
  const bas = items.filter((i) => i.stock < i.threshold).length;
  if (bas > 0) out.push({ key: "stock_low", signal: "crit", vars: { n: bas }, tab: "stock" });
  if (seen.reliefs > 0) out.push({ key: "relief_due", signal: "warn", vars: { n: seen.reliefs }, tab: "out" });
  const hs = items.filter((i) => i.cond === "oos").length;
  if (hs > 0) out.push({ key: "stock_oos", signal: "warn", vars: { n: hs }, tab: "stock" });
  if (seen.vehiclesDown > 0) out.push({ key: "vehicles_down", signal: "warn", vars: { n: seen.vehiclesDown }, tab: "veh" });
  out.push(...orderTodos(seen.orders));
  return out;
}

// --- demander -----------------------------------------------------------------------------

export type RequestKey =
  | "evac_out" | "medics" | "oxygen" | "blood" | "power" | "drugs" | "water" | "food" | "bedding" | "sanitary" | "places" | "evac_in"
  | "body_transport" | "body_bags" | "cold_room" | "forensic" | "fuel" | "relief" | "gear" | "spares" | "restock" | "carrier" | "other";

/** Ce qu'une entité demande le plus souvent, et la nature du besoin dans la file de ceux qui répondent. */
export const REQUEST_KIND: Record<RequestKey, QueueKind> = {
  evac_out: "evac", evac_in: "evac", places: "shelter",
  medics: "medical", oxygen: "medical", blood: "medical", drugs: "medical", power: "logistics", water: "logistics", food: "logistics",
  bedding: "logistics", sanitary: "logistics", body_transport: "logistics", body_bags: "logistics", cold_room: "logistics", forensic: "medical",
  fuel: "logistics", relief: "unit", gear: "logistics", spares: "logistics", restock: "logistics", carrier: "logistics", other: "logistics",
};

export const REQUESTS_OF: Record<PosteKind, readonly RequestKey[]> = {
  hospital: ["evac_out", "medics", "oxygen", "blood", "power", "drugs", "other"],
  field_hospital: ["evac_out", "medics", "drugs", "blood", "oxygen", "water", "power", "other"],
  shelter: ["water", "food", "bedding", "drugs", "sanitary", "places", "evac_in", "other"],
  morgue: ["body_transport", "body_bags", "cold_room", "forensic", "power", "other"],
  unit: ["relief", "fuel", "food", "gear", "evac_in", "other"],
  equipment: ["restock", "spares", "carrier", "fuel", "other"],
};

/** Borne du serveur (`NEED_LIMITS.label`). */
export const REQUEST_LABEL_MAX = 160;

/** La demande telle que le répartiteur la lira ; `other` n'a que la phrase du responsable. */
export function requestLabel(key: RequestKey, title: string, detail: string, pattern: string): string {
  const d = detail.trim().replace(/\s+/g, " ");
  const label = key === "other" ? d : d ? pattern.replace("{what}", title).replace("{detail}", d) : title;
  return label.slice(0, REQUEST_LABEL_MAX);
}

/** L'opération proposée d'abord : celle que l'entité sert, sinon la seule en cours, sinon aucune. */
export function defaultIncident(open: readonly { id: string }[], served: readonly string[]): string {
  return served.find((id) => open.some((i) => i.id === id)) ?? (open.length === 1 ? open[0].id : "");
}
