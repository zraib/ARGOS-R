// ============================================================================
// IRIS — registre des plans : types du contrat et lectures pures de l'écran
//
// Les plans viennent de `/plans` (ADR 0020 et 0084) ; ce fichier ne fait que les
// compter, les filtrer et dire quels gestes un plan permet, sans état. Les
// règles qui comptent sont celles du serveur : l'écran ne propose que ce que
// le serveur acceptera.
// ============================================================================

import type { PlanContentBody } from "@/lib/api-client";
import type { components } from "@/lib/api-client/openapi";
import { ACT_LEVEL, regionLevel, type HazardKind, type Level, type RegionWatch } from "@/lib/anticipation/vigilance";
import { ROLE_GROUPS, type Role } from "@/lib/roles";

type Schemas = components["schemas"];
/** Le registre tel que `/plans` le sert. */
export type PlansRegisterView = Schemas["PlansRegisterView"];
export type Plan = Schemas["PlanView"];
export type PlanEvent = Schemas["PlanEvent"];
export type PlanStatus = Schemas["PlanStatus"];
export type PlanField = Schemas["PlanField"];
export type PlanAction = Plan["actions"][number];
export type PlanHazard = Plan["hazards"][number];

/** Les aléas qu'un plan peut couvrir : les sept que la veille mesure, puis ceux qu'elle ne mesure pas. */
export const PLAN_HAZARDS: readonly PlanHazard[] = ["quake", "flood", "rain", "wind", "cold", "heat", "fire", "nrbc", "epidemic"];

/** Ceux à qui un plan confie une action : tous, sauf l'administration et les responsables d'entité. */
export type PlanOwner = PlanContentBody["actions"][number]["owner"];
export const PLAN_OWNERS = ROLE_GROUPS.filter((g) => g.key !== "station" && g.key !== "responsables").flatMap((g) => [...g.roles]) as readonly PlanOwner[];

/** L'ordre dans lequel l'écran présente les états (le filtre, les compteurs). */
export const STATUS_ORDER: readonly PlanStatus[] = ["active", "review", "draft", "expired"];

/** États qu'un plan peut prendre à son inscription (jamais expiré). */
export type InitialStatus = Exclude<PlanStatus, "expired">;
export const INITIAL_STATUSES: readonly InitialStatus[] = ["draft", "review", "active"];

/**
 * Passages permis, dans l'ordre où l'écran propose les boutons : le geste
 * attendu d'abord. Même table que le serveur (`TRANSITIONS`).
 */
export const NEXT_STATUSES: Readonly<Record<PlanStatus, readonly PlanStatus[]>> = {
  draft: ["review"],
  review: ["active", "draft"],
  active: ["review", "expired"],
  expired: ["draft"],
};

/** Bornes du serveur (`PLAN_LIMITS`). */
export const PLAN_LIMITS = { name: 160, place: 120, version: 20, note: 1000, action: 240, actions: 30 } as const;

/** Les délais proposés, en minutes après le déclenchement. */
export const DELAYS: readonly number[] = [0, 15, 30, 60, 90, 120, 180, 360, 720, 1440, 2880, 4320, 10080];

/** Un délai dans l'unité où il se lit : 90 min, 2 h, 24 h, 3 jours. */
export function delayParts(minutes: number): { n: number; unit: "now" | "min" | "h" | "d" } {
  if (minutes === 0) return { n: 0, unit: "now" };
  if (minutes >= 2880 && minutes % 1440 === 0) return { n: minutes / 1440, unit: "d" };
  if (minutes >= 120 && minutes % 60 === 0) return { n: minutes / 60, unit: "h" };
  return { n: minutes, unit: "min" };
}

/** Combien de plans à chaque état ; `triggered` compte parmi ceux en vigueur. */
export type PlansSummary = Record<"total" | "triggered" | PlanStatus, number>;

export function summarise(list: readonly Plan[]): PlansSummary {
  const n = (s: PlanStatus) => list.filter((p) => p.status === s).length;
  return { total: list.length, active: n("active"), triggered: list.filter((p) => p.triggered !== null).length, review: n("review"), draft: n("draft"), expired: n("expired") };
}

/** Texte sans accents ni casse, pour la recherche. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Ce que le registre montre : un état (ou les déclenchés), un aléa, une région, un texte. */
export interface PlansFilter {
  status: "all" | "triggered" | PlanStatus;
  hazard: PlanHazard | null;
  region: string | null;
  query: string;
}
export const NO_FILTER: PlansFilter = { status: "all", hazard: null, region: null, query: "" };

export const coversRegion = (p: Pick<Plan, "national" | "regions">, region: string): boolean => p.national || p.regions.includes(region);

export function filterPlans(list: readonly Plan[], f: PlansFilter): Plan[] {
  const q = plain(f.query.trim());
  return list.filter(
    (p) =>
      (f.status === "all" || (f.status === "triggered" ? p.triggered !== null : p.status === f.status)) &&
      (f.hazard === null || p.hazards.includes(f.hazard)) &&
      (f.region === null || coversRegion(p, f.region)) &&
      (!q || plain([p.id, p.name, p.place, ...p.regions, ...p.actions.map((a) => a.text)].join(" ")).includes(q)),
  );
}

/** Le contenu d'un plan se modifie en brouillon et en révision ; une version en vigueur est figée. */
export function contentEditable(plan: Pick<Plan, "status">): boolean {
  return plan.status === "draft" || plan.status === "review";
}

/** Un plan entre en vigueur avec un territoire et une action au moins ; ce qui lui manque, sinon. */
export function missingForForce(plan: Pick<Plan, "national" | "regions" | "actions">): ("scope" | "actions")[] {
  return [...(plan.national || plan.regions.length > 0 ? [] : (["scope"] as const)), ...(plan.actions.length > 0 ? [] : (["actions"] as const))];
}

/** Les passages que l'écran propose : aucun tant que le plan est déclenché (il se lève d'abord). */
export function nextStatuses(plan: Pick<Plan, "status" | "triggered" | "national" | "regions" | "actions">): readonly PlanStatus[] {
  if (plan.triggered) return [];
  return NEXT_STATUSES[plan.status].filter((to) => to !== "active" || missingForForce(plan).length === 0);
}

/** Le dernier geste (l'historique garde toujours la création). */
export function lastEvent(plan: Pick<Plan, "history">): PlanEvent | null {
  return plan.history.length > 0 ? plan.history[plan.history.length - 1] : null;
}

/** Le jour de révision est passé, sur un plan dont on se sert. */
export const reviewDue = (plan: Pick<Plan, "status" | "reviewBy">, today: string): boolean => plan.status === "active" && plan.reviewBy !== null && plan.reviewBy < today;

/** Les actions dans l'ordre où elles sont dues. */
export const inOrder = (actions: readonly PlanAction[]): PlanAction[] => [...actions].sort((a, b) => a.delay - b.delay || a.id.localeCompare(b.id, "en", { numeric: true }));

/** Une action immédiate n'est pas en retard à la seconde où le plan se déclenche : le temps d'être prévenu et d'agir. */
const IMMEDIATE_GRACE_MS = 15 * 60_000;

/** L'échéance est passée sans que l'action soit faite. */
export const isLate = (a: Pick<PlanAction, "done" | "dueAt" | "delay">, now: number): boolean =>
  !a.done && a.dueAt !== null && Date.parse(a.dueAt) + (a.delay === 0 ? IMMEDIATE_GRACE_MS : 0) < now;

/** Où en est un plan déclenché : ce qui est fait, ce qui est en retard, ce qui vient. */
export interface PlanProgress {
  done: number;
  total: number;
  late: PlanAction[];
  next: PlanAction | null;
}
export function progressOf(plan: Pick<Plan, "actions">, now: number): PlanProgress {
  const left = inOrder(plan.actions).filter((a) => !a.done);
  const late = left.filter((a) => isLate(a, now));
  return { done: plan.actions.length - left.length, total: plan.actions.length, late, next: left.find((a) => !late.includes(a)) ?? null };
}

/** Les actions des plans déclenchés, par fonction : faites, en retard, à venir ; les plus en retard d'abord. */
export function loadByOwner(plans: readonly Plan[], now: number): { owner: Role; done: number; late: number; left: number }[] {
  const rows = new Map<Role, { owner: Role; done: number; late: number; left: number }>();
  for (const p of plans.filter((x) => x.triggered)) {
    const late = new Set(progressOf(p, now).late);
    for (const a of p.actions) {
      const row = rows.get(a.owner) ?? { owner: a.owner, done: 0, late: 0, left: 0 };
      row[a.done ? "done" : late.has(a) ? "late" : "left"] += 1;
      rows.set(a.owner, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.late - a.late || b.left - a.left || b.done - a.done || a.owner.localeCompare(b.owner));
}

/** Une région et un aléa : les plans qui valent là, et la vigilance annoncée. */
export interface CoverCell {
  region: string;
  hazard: PlanHazard;
  force: Plan[];
  /** En brouillon ou en révision : ils ne protègent pas encore. */
  coming: Plan[];
  level: Level | null;
  state: "triggered" | "active" | "missing" | "coming" | "none";
}

/** La couverture du pays. Un aléa orange ou rouge sans plan en vigueur est un manque. */
export function coverOf(plans: readonly Plan[], regions: readonly string[], watch: readonly RegionWatch[]): CoverCell[][] {
  return regions.map((region) => {
    const seen = watch.find((r) => r.region === region);
    return PLAN_HAZARDS.map((hazard): CoverCell => {
      const here = plans.filter((p) => p.hazards.includes(hazard) && coversRegion(p, region));
      const force = here.filter((p) => p.status === "active");
      const coming = here.filter((p) => p.status === "draft" || p.status === "review");
      const level = seen && hazard !== "nrbc" && hazard !== "epidemic" ? regionLevel(seen, hazard as HazardKind, null) : null;
      const state = force.some((p) => p.triggered) ? "triggered" : force.length > 0 ? "active" : (level ?? 0) >= ACT_LEVEL ? "missing" : coming.length > 0 ? "coming" : "none";
      return { region, hazard, force, coming, level, state };
    });
  });
}

/** Les plans en vigueur faits pour une opération : même aléa, même région. */
export const HAZARDS_OF_TYPE: Readonly<Record<string, readonly PlanHazard[]>> = {
  earthquake: ["quake"],
  building_collapse: ["quake"],
  flood: ["flood", "rain"],
  storm: ["wind", "rain"],
  landslide: ["rain"],
  wildfire: ["fire"],
  coldwave: ["cold"],
  drought: ["heat"],
  epidemic: ["epidemic"],
  industrial: ["nrbc"],
  nrbc: ["nrbc"],
};
export function plansFor(plans: readonly Plan[], op: { id: string; type: string; region: string }): Plan[] {
  const wanted = HAZARDS_OF_TYPE[op.type] ?? [];
  const engaged = (p: Plan) => p.triggered?.incidentId === op.id;
  return plans
    .filter((p) => p.status === "active" && (engaged(p) || (coversRegion(p, op.region) && p.hazards.some((h) => wanted.includes(h)))))
    .sort((a, b) => Number(engaged(b)) - Number(engaged(a)) || a.name.localeCompare(b.name));
}

/** Le plan convient-il à cette opération ? Sans aléa (plan de soutien), la région suffit. */
export function suits(plan: Pick<Plan, "hazards" | "national" | "regions">, op: { type: string; region: string }): boolean {
  return coversRegion(plan, op.region) && (plan.hazards.length === 0 || plan.hazards.some((h) => (HAZARDS_OF_TYPE[op.type] ?? []).includes(h)));
}

/** Une action telle que le formulaire la tient. */
export interface ActionDraft {
  key: string;
  id?: string;
  text: string;
  owner: PlanOwner | "";
  delay: number;
}

/** Ce qu'on saisit pour un plan, tel que le formulaire le tient. */
export interface PlanDraft {
  name: string;
  hazards: PlanHazard[];
  national: boolean;
  regions: string[];
  place: string;
  version: string;
  note: string;
  reviewBy: string;
  actions: ActionDraft[];
}

export const EMPTY_DRAFT: PlanDraft = { name: "", hazards: [], national: false, regions: [], place: "", version: "v1.0", note: "", reviewBy: "", actions: [] };

type Content = Pick<Plan, "name" | "hazards" | "national" | "regions" | "place" | "version" | "note" | "reviewBy"> & { actions: readonly Pick<PlanAction, "id" | "text" | "owner" | "delay">[] };

export function draftOf(plan: Content): PlanDraft {
  return {
    name: plan.name,
    hazards: [...plan.hazards],
    national: plan.national,
    regions: [...plan.regions],
    place: plan.place,
    version: plan.version,
    note: plan.note,
    reviewBy: plan.reviewBy ?? "",
    actions: plan.actions.map(({ id, text, owner, delay }) => ({ key: id, id, text, owner: owner as PlanOwner, delay })),
  };
}

/** Une ligne laissée vide est ignorée ; une ligne à moitié remplie attend la suite. */
const filled = (d: PlanDraft) => d.actions.filter((a) => a.text.trim() || a.owner);

/** Ce qui est prêt, une réponse par exigence du serveur. */
export function draftChecks(d: PlanDraft): Record<"name" | "scope" | "version" | "actions", boolean> {
  return {
    name: d.name.trim().length > 0,
    scope: d.national || d.regions.length > 0,
    version: d.version.trim().length > 0,
    actions: filled(d).every((a) => a.text.trim() !== "" && a.owner !== ""),
  };
}

/** Le corps envoyé au serveur, bords nettoyés (le serveur nettoie aussi l'intérieur). */
export function bodyOf(d: PlanDraft): PlanContentBody {
  return {
    name: d.name.trim(),
    hazards: d.hazards,
    national: d.national,
    regions: (d.national ? [] : d.regions) as PlanContentBody["regions"],
    place: d.place.trim(),
    version: d.version.trim(),
    note: d.note.trim(),
    ...(d.reviewBy ? { reviewBy: d.reviewBy } : {}),
    actions: filled(d).map((a) => ({ ...(a.id ? { id: a.id } : {}), text: a.text.trim(), owner: a.owner as PlanOwner, delay: a.delay })),
  };
}

/** Le formulaire diffère-t-il du plan (blancs ignorés, comme le serveur) ? */
export function draftChanged(d: PlanDraft, plan: Content): boolean {
  const flat = (x: PlanDraft) => {
    const b = bodyOf(x);
    return JSON.stringify({ ...b, hazards: [...b.hazards].sort(), regions: [...b.regions].sort() }, (_, v: unknown) => (typeof v === "string" ? v.replace(/[ \t]+/g, " ") : v));
  };
  return flat(d) !== flat(draftOf(plan));
}
