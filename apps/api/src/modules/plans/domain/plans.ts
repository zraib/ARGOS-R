// ============================================================================
// IRIS — le registre des plans : les plans d'urgence de la station, leur cycle
// de vie et leur déclenchement
//
// Règles pures, sans NestJS ni stockage (ADR 0020, ADR 0084).
//
// Un plan dit TROIS choses, et la station s'en sert : ce qu'il couvre (les
// aléas, les régions), ce qu'il fait faire (des actions, chacune à une fonction
// et sous un délai) et jusqu'à quand il est bon (sa date de révision). Sans
// action ni territoire, il n'entre pas en vigueur : le déclencher ne ferait rien.
//
// Un plan suit un cycle de vie : brouillon → en révision → en vigueur →
// expiré. Seul un plan EN VIGUEUR se déclenche ; un plan déclenché se lève
// avant de changer d'état ou d'être retiré. Le contenu d'un plan se modifie en brouillon ou en révision : une version en
// vigueur est figée, on ouvre une révision pour la changer.
//
// Chaque geste s'inscrit dans l'historique du plan, avec son auteur et l'heure
// du serveur.
// ============================================================================

import { PLAN_HAZARDS, hazardsInText, regionsInText, type PlanHazard } from "@/modules/plans/domain/coverage";
import { ROLES, type Role } from "@/shared/permissions";
import { REGIONS } from "@/shared/regions";

/** Où en est le plan : brouillon, en révision, en vigueur, expiré. */
export type PlanStatus = "draft" | "review" | "active" | "expired";
export const PLAN_STATUSES: readonly PlanStatus[] = ["draft", "review", "active", "expired"];

/** États qu'un plan peut prendre à sa création. */
export const INITIAL_STATUSES: readonly PlanStatus[] = ["draft", "review", "active"];

/**
 * Passages permis d'un état à l'autre :
 * - brouillon → révision (soumis) ;
 * - révision → en vigueur (validé) ou → brouillon (renvoyé) ;
 * - en vigueur → révision (révision ouverte) ou → expiré (retiré du service) ;
 * - expiré → brouillon (remis à l'étude).
 */
export const TRANSITIONS: Readonly<Record<PlanStatus, readonly PlanStatus[]>> = {
  draft: ["review"],
  review: ["active", "draft"],
  active: ["review", "expired"],
  expired: ["draft"],
};

/** Champs du contenu d'un plan. */
export type PlanField = "name" | "hazards" | "scope" | "version" | "reviewBy" | "note" | "actions";
export const PLAN_FIELDS: readonly PlanField[] = ["name", "hazards", "scope", "version", "reviewBy", "note", "actions"];
/** Les champs d'avant l'ADR 0084, encore nommés dans d'anciens historiques. */
const LEGACY_FIELDS: Record<string, PlanField> = { type: "hazards", zone: "scope" };

/** Les fonctions à qui un plan peut confier une action : la chaîne militaire et ses collaborateurs civils. */
export const PLAN_OWNERS = ROLES.filter((r) => r !== "superadmin" && r !== "admin" && !r.startsWith("resp_"));

/** Ce que le plan fait faire : quoi, par qui, sous quel délai. */
export interface PlanAction {
  /** « A-<n> », propre au plan. */
  id: string;
  text: string;
  /** La fonction qui s'en charge. */
  owner: Role;
  /** Minutes après le déclenchement ; 0 : tout de suite. */
  delay: number;
}

/** Une action cochée : quand, par qui. */
export interface PlanActionDone {
  id: string;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
}

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface PlanActor {
  username: string;
  /** Nom affiché au moment du geste (grade et nom). */
  name: string;
}

/** Le plan est déclenché : depuis quand, par qui. */
export interface PlanTrigger {
  /** Horodatage serveur (ISO 8601). */
  since: string;
  by: string;
  byName: string;
  /** L'opération pour laquelle il est déclenché ; absente : à titre préventif. */
  incidentId?: string;
  /** Les actions faites depuis. */
  done: PlanActionDone[];
}

/** Nature d'un geste de l'historique. */
export type PlanEventKind = "created" | "edited" | "status" | "triggered" | "stood_down";
export const PLAN_EVENT_KINDS: readonly PlanEventKind[] = ["created", "edited", "status", "triggered", "stood_down"];

/** Un geste sur le plan. */
export interface PlanEvent {
  kind: PlanEventKind;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
  /** État pris (création, changement d'état). */
  status?: PlanStatus;
  /** Champs modifiés (modification). */
  fields?: PlanField[];
  /** Version après le geste (création, modification de la version). */
  version?: string;
  /** L'opération visée (déclenchement). */
  incidentId?: string;
  /** Actions faites, sur le total (levée). */
  done?: number;
  total?: number;
}

/** Un plan du registre. */
export interface Plan {
  /** « PL-<n> », attribué par le serveur. */
  id: string;
  name: string;
  /** Les aléas que le plan couvre ; vide : un plan de soutien (évacuation, transport). */
  hazards: PlanHazard[];
  /** Il vaut pour tout le pays. */
  national: boolean;
  /** Les régions couvertes ; vide quand il est national, ou quand le territoire reste à préciser. */
  regions: string[];
  /** Le lieu visé, s'il est plus précis qu'une région (« Bassin de l'Ourika ») ; peut être vide. */
  place: string;
  /** Version du document (« v4.2 »). */
  version: string;
  /** Note libre : objet, référence du document, service pilote ; peut être vide. */
  note: string;
  /** Le jour où il doit avoir été revu (AAAA-MM-JJ) ; null : pas d'échéance. */
  reviewBy: string | null;
  /** Ce qu'il fait faire, dans l'ordre. */
  actions: PlanAction[];
  status: PlanStatus;
  /** Le plan est-il déclenché ; null sinon. */
  triggered: PlanTrigger | null;
  /** Dernier geste (ISO 8601). */
  updatedAt: string;
  /** Gestes, du plus ancien au plus récent. */
  history: PlanEvent[];
  /** Plan de démonstration (retiré quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** L'état tenu par le module. */
export interface PlansState {
  items: Plan[];
  /** Compteur des identifiants attribués (jamais réutilisés). */
  seq: number;
}

/** Ce qu'on saisit pour un plan (création ou modification). */
export interface PlanInput {
  name: string;
  hazards: readonly string[];
  national: boolean;
  regions: readonly string[];
  place?: string;
  version: string;
  note?: string;
  reviewBy?: string | null;
  actions: readonly { id?: string; text: string; owner: string; delay: number }[];
}

/** Création : le contenu, et l'état de départ (brouillon par défaut). */
export interface NewPlanInput extends PlanInput {
  status?: string;
}

export const PLAN_LIMITS = {
  nameChars: 160,
  placeChars: 120,
  versionChars: 20,
  noteChars: 1000,
  /** Actions au plus par plan. */
  actions: 30,
  actionChars: 200,
  /** Délai le plus long d'une action : trente jours. */
  delayMinutes: 43_200,
  /** Gestes gardés par plan ; les plus anciens sortent au-delà (sauf la création). */
  history: 50,
  /** Plans au plus dans le registre. */
  items: 2000,
} as const;

export function emptyPlansState(): PlansState {
  return { items: [], seq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class PlanValidationError extends Error {}

/** Le plan visé n'existe pas. */
export class PlanNotFoundError extends Error {}

/** Le geste n'a pas de sens dans l'état présent du plan. */
export class PlanStateError extends Error {}

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** Une note garde ses retours à la ligne, sans en empiler plus de deux. */
const cleanNote = (s: unknown) =>
  typeof s === "string" ? s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";

/** Ce que porte un plan, hors son état et son histoire. */
type PlanContent = Pick<Plan, "name" | "hazards" | "national" | "regions" | "place" | "version" | "note" | "reviewBy" | "actions">;

/** Un jour du calendrier, et pas le 31 février. */
function isDay(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

const actionNumber = (id: string) => Number(/^A-(\d+)$/.exec(id)?.[1] ?? 0);

/** Les actions validées. Une action connue garde sa référence ; une nouvelle en reçoit une, jamais réutilisée dans ce plan. */
function actionsOf(input: PlanInput["actions"], known: readonly PlanAction[]): PlanAction[] {
  if (input.length > PLAN_LIMITS.actions) throw new PlanValidationError(`Actions : ${PLAN_LIMITS.actions} au plus.`);
  const ids = new Set(known.map((a) => a.id));
  let seq = Math.max(0, ...known.map((a) => actionNumber(a.id)));
  const claimed = new Set(input.map((a) => a.id));
  const seen = new Set<string>();
  return input.map((a, i) => {
    const text = clean(a.text);
    if (!text) throw new PlanValidationError(`Action ${i + 1} : dites ce qu'il faut faire.`);
    if (text.length > PLAN_LIMITS.actionChars) throw new PlanValidationError(`Action ${i + 1} : ${PLAN_LIMITS.actionChars} caractères au plus.`);
    if (!PLAN_OWNERS.includes(a.owner as Role)) throw new PlanValidationError(`Action ${i + 1} : la fonction qui s'en charge est inconnue.`);
    if (!Number.isInteger(a.delay) || a.delay < 0 || a.delay > PLAN_LIMITS.delayMinutes) throw new PlanValidationError(`Action ${i + 1} : le délai va de 0 minute à 30 jours.`);
    // La même action, renvoyée sans sa référence, reste la même action.
    const same = known.find((k) => !claimed.has(k.id) && !seen.has(k.id) && k.text === text && k.owner === a.owner && k.delay === a.delay);
    const id = a.id && ids.has(a.id) && !seen.has(a.id) ? a.id : (same?.id ?? `A-${(seq += 1)}`);
    seen.add(id);
    return { id, text, owner: a.owner as Role, delay: a.delay };
  });
}

/** Le contenu validé d'un plan. */
function contentOf(input: PlanInput, known: readonly PlanAction[] = []): PlanContent {
  const name = clean(input.name);
  const version = clean(input.version);
  const place = clean(input.place);
  const note = cleanNote(input.note);
  const reviewBy = clean(input.reviewBy) || null;
  if (!name) throw new PlanValidationError("Le nom du plan est requis.");
  if (!version) throw new PlanValidationError("La version est requise.");
  if (name.length > PLAN_LIMITS.nameChars) throw new PlanValidationError(`Nom : ${PLAN_LIMITS.nameChars} caractères au plus.`);
  if (place.length > PLAN_LIMITS.placeChars) throw new PlanValidationError(`Lieu : ${PLAN_LIMITS.placeChars} caractères au plus.`);
  if (version.length > PLAN_LIMITS.versionChars) throw new PlanValidationError(`Version : ${PLAN_LIMITS.versionChars} caractères au plus.`);
  if (note.length > PLAN_LIMITS.noteChars) throw new PlanValidationError(`Note : ${PLAN_LIMITS.noteChars} caractères au plus.`);
  if (input.hazards.some((h) => !PLAN_HAZARDS.includes(h as PlanHazard))) throw new PlanValidationError("Aléa inconnu.");
  if (input.regions.some((r) => !REGIONS.includes(r as (typeof REGIONS)[number]))) throw new PlanValidationError("Région inconnue.");
  const national = input.national === true;
  if (!national && input.regions.length === 0) throw new PlanValidationError("Dites où le plan vaut : tout le pays, ou une région au moins.");
  if (reviewBy !== null && !isDay(reviewBy)) throw new PlanValidationError("Date de révision attendue : AAAA-MM-JJ.");
  return {
    name,
    // L'ordre est celui du référentiel : deux saisies égales rendent le même plan.
    hazards: PLAN_HAZARDS.filter((h) => input.hazards.includes(h)),
    national,
    regions: national ? [] : REGIONS.filter((r) => input.regions.includes(r)),
    place,
    version,
    note,
    reviewBy,
    actions: actionsOf(input.actions, known),
  };
}

/** Un plan entre en vigueur quand le déclencher ferait quelque chose, quelque part. */
function assertUsable(plan: Pick<Plan, "national" | "regions" | "actions">): void {
  if (!plan.national && plan.regions.length === 0) throw new PlanStateError("Le territoire du plan reste à préciser avant de le mettre en vigueur.");
  if (plan.actions.length === 0) throw new PlanStateError("Un plan sans action ne fait rien faire : inscrivez-en une avant de le mettre en vigueur.");
}

/** Le plan vaut-il pour cette région ? */
export function coversRegion(plan: Pick<Plan, "national" | "regions">, region: string): boolean {
  return plan.national || plan.regions.includes(region);
}

/** Les champs qui changent d'un contenu à l'autre. */
function changedFields(from: PlanContent, to: PlanContent): PlanField[] {
  const part: Record<PlanField, (c: PlanContent) => unknown> = {
    name: (c) => c.name,
    hazards: (c) => c.hazards,
    scope: (c) => [c.national, c.regions, c.place],
    version: (c) => c.version,
    reviewBy: (c) => c.reviewBy,
    note: (c) => c.note,
    actions: (c) => c.actions,
  };
  return PLAN_FIELDS.filter((f) => JSON.stringify(part[f](from)) !== JSON.stringify(part[f](to)));
}

function statusOf(input: unknown): PlanStatus {
  if (!PLAN_STATUSES.includes(input as PlanStatus)) throw new PlanValidationError("État attendu : draft, review, active ou expired.");
  return input as PlanStatus;
}

/**
 * Ajoute un geste à l'historique, dans sa limite. La création reste toujours
 * en tête : c'est elle qui dit d'où vient le plan.
 */
function withEvent(history: readonly PlanEvent[], event: PlanEvent): PlanEvent[] {
  const next = [...history, event];
  if (next.length <= PLAN_LIMITS.history) return next;
  const [first, ...rest] = next;
  return first.kind === "created" ? [first, ...rest.slice(rest.length - (PLAN_LIMITS.history - 1))] : next.slice(-PLAN_LIMITS.history);
}

function find(state: PlansState, id: string): number {
  const index = state.items.findIndex((p) => p.id === id);
  if (index < 0) throw new PlanNotFoundError(`Plan ${id} introuvable.`);
  return index;
}

function replaceAt(state: PlansState, index: number, plan: Plan): PlansState {
  const items = [...state.items];
  items[index] = plan;
  return { ...state, items };
}

/** Inscrit un plan au registre. */
export function createPlan(state: PlansState, input: NewPlanInput, actor: PlanActor, at: string, id: string): PlansState {
  const content = contentOf(input);
  const status = input.status === undefined ? "draft" : statusOf(input.status);
  if (!INITIAL_STATUSES.includes(status)) throw new PlanValidationError("Un plan s'inscrit en brouillon, en révision ou en vigueur.");
  if (status === "active") assertUsable(content);
  if (state.items.length >= PLAN_LIMITS.items) throw new PlanStateError(`Le registre tient ${PLAN_LIMITS.items} plans au plus.`);
  const plan: Plan = {
    id,
    ...content,
    status,
    triggered: null,
    updatedAt: at,
    history: [{ kind: "created", at, by: actor.username, byName: actor.name, status, version: content.version }],
  };
  return { ...state, items: [...state.items, plan] };
}

/**
 * Modifie le contenu d'un plan en brouillon ou en révision. Rend l'état tel
 * quel (même objet) si rien ne change : il n'y a alors rien à inscrire.
 */
export function editPlan(state: PlansState, id: string, input: PlanInput, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  const content = contentOf(input, plan.actions);
  if (plan.status === "active" || plan.status === "expired") {
    throw new PlanStateError(
      plan.status === "active"
        ? "Un plan en vigueur ne se modifie pas : ouvrez une révision."
        : "Un plan expiré ne se modifie pas : remettez-le en brouillon.",
    );
  }
  const fields = changedFields(plan, content);
  if (fields.length === 0) return state;
  const event: PlanEvent = {
    kind: "edited",
    at,
    by: actor.username,
    byName: actor.name,
    fields,
    ...(fields.includes("version") ? { version: content.version } : {}),
  };
  return replaceAt(state, index, { ...plan, ...content, updatedAt: at, history: withEvent(plan.history, event) });
}

/** Fait passer un plan d'un état à un autre, selon les passages permis. */
export function setPlanStatus(state: PlansState, id: string, to: unknown, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  const status = statusOf(to);
  if (plan.status === status) throw new PlanStateError("Le plan est déjà dans cet état.");
  if (!TRANSITIONS[plan.status].includes(status)) {
    throw new PlanStateError(`Passage impossible : ${plan.status} → ${status}.`);
  }
  if (plan.triggered) throw new PlanStateError("Le plan est déclenché : levez-le d'abord.");
  if (status === "active") assertUsable(plan);
  const event: PlanEvent = { kind: "status", at, by: actor.username, byName: actor.name, status };
  return replaceAt(state, index, { ...plan, status, updatedAt: at, history: withEvent(plan.history, event) });
}

/** Déclenche un plan en vigueur, pour une opération ou à titre préventif. Ses actions sont à faire. */
export function triggerPlan(state: PlansState, id: string, incidentId: string | undefined, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  if (plan.triggered) throw new PlanStateError("Le plan est déjà déclenché.");
  if (plan.status !== "active") throw new PlanStateError("Seul un plan en vigueur se déclenche.");
  const op = incidentId ? { incidentId } : {};
  const event: PlanEvent = { kind: "triggered", at, by: actor.username, byName: actor.name, ...op };
  return replaceAt(state, index, {
    ...plan,
    triggered: { since: at, by: actor.username, byName: actor.name, ...op, done: [] },
    updatedAt: at,
    history: withEvent(plan.history, event),
  });
}

/** Lève un plan déclenché. L'historique garde ce qui a été fait, et sur combien. */
export function standPlanDown(state: PlansState, id: string, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  if (!plan.triggered) throw new PlanStateError("Le plan n'est pas déclenché.");
  const event: PlanEvent = { kind: "stood_down", at, by: actor.username, byName: actor.name, done: plan.triggered.done.length, total: plan.actions.length };
  return replaceAt(state, index, { ...plan, triggered: null, updatedAt: at, history: withEvent(plan.history, event) });
}

/** Coche une action d'un plan déclenché, ou la décoche si c'était une erreur. */
export function setActionDone(state: PlansState, id: string, actionId: string, done: boolean, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  if (!plan.triggered) throw new PlanStateError("Le plan n'est pas déclenché.");
  if (!plan.actions.some((a) => a.id === actionId)) throw new PlanNotFoundError(`Action ${actionId} introuvable.`);
  const before = plan.triggered.done;
  if (before.some((d) => d.id === actionId) === done) throw new PlanStateError(done ? "Cette action est déjà faite." : "Cette action n'est pas cochée.");
  const after = done ? [...before, { id: actionId, at, by: actor.username, byName: actor.name }] : before.filter((d) => d.id !== actionId);
  return replaceAt(state, index, { ...plan, triggered: { ...plan.triggered, done: after }, updatedAt: at });
}

/** Retire un plan du registre (inscription en double, erreur). */
export function removePlan(state: PlansState, id: string): PlansState {
  const plan = state.items[find(state, id)];
  if (plan.triggered) throw new PlanStateError("Le plan est déclenché : levez-le avant de le retirer.");
  return { ...state, items: state.items.filter((p) => p.id !== id) };
}

/** « PL-14 · Plan séisme », la façon dont la main courante nomme un plan. */
export function planLabel(plan: Pick<Plan, "id" | "name">): string {
  return `${plan.id} · ${plan.name}`;
}

/** Numéro d'un identifiant « PL-<n> » (0 s'il n'en a pas). */
export function planNumber(id: string): number {
  return Number(/^PL-(\d+)$/.exec(id)?.[1] ?? 0);
}

/**
 * Ce que couvre un plan relu. Un plan d'avant l'ADR 0084 n'avait que deux textes
 * libres, le type et la zone : on y lit les aléas et les régions nommés sans
 * ambiguïté. Le reste du texte n'est pas perdu : la zone devient le lieu, le
 * type rejoint la note. Un territoire illisible reste « à préciser ».
 */
function restoreContent(p: Partial<Plan> & { type?: unknown; zone?: unknown }): Pick<Plan, "hazards" | "national" | "regions" | "place" | "note" | "reviewBy" | "actions"> {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (!Array.isArray(p.hazards)) {
    const zone = str(p.zone);
    const named = regionsInText(zone, REGIONS);
    const plainZone = named?.length === 1 && named[0] === zone;
    const type = str(p.type);
    return {
      hazards: hazardsInText(`${str(p.name)} ${type}`),
      national: named !== null && named.length === 0,
      regions: named ?? [],
      place: named?.length === 0 || plainZone ? "" : zone,
      note: [str(p.note), type && `Famille : ${type}.`].filter(Boolean).join("\n").slice(0, PLAN_LIMITS.noteChars),
      reviewBy: null,
      actions: [],
    };
  }
  const regions = Array.isArray(p.regions) ? p.regions : [];
  return {
    hazards: PLAN_HAZARDS.filter((h) => p.hazards!.includes(h)),
    national: p.national === true,
    regions: p.national === true ? [] : REGIONS.filter((r) => regions.includes(r)),
    place: str(p.place),
    note: str(p.note),
    reviewBy: typeof p.reviewBy === "string" && isDay(p.reviewBy) ? p.reviewBy : null,
    actions: (Array.isArray(p.actions) ? p.actions : [])
      .filter((a): a is PlanAction => !!a && typeof a === "object" && typeof (a as PlanAction).id === "string" && !!str((a as PlanAction).text) && PLAN_OWNERS.includes((a as PlanAction).owner))
      .map((a) => ({ id: a.id, text: a.text, owner: a.owner, delay: Number.isInteger(a.delay) && a.delay >= 0 ? a.delay : 0 })),
  };
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restorePlansState(raw: unknown): PlansState {
  const base = emptyPlansState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<PlansState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const count = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0;
  const event = (v: unknown): PlanEvent | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<PlanEvent>;
    if (!PLAN_EVENT_KINDS.includes(e.kind as PlanEventKind) || typeof e.at !== "string") return null;
    const fields = Array.isArray(e.fields) ? [...new Set(e.fields.map((f) => LEGACY_FIELDS[f] ?? f))].filter((f): f is PlanField => PLAN_FIELDS.includes(f)) : [];
    return {
      kind: e.kind as PlanEventKind,
      at: e.at,
      by: str(e.by),
      byName: str(e.byName),
      ...(PLAN_STATUSES.includes(e.status as PlanStatus) ? { status: e.status } : {}),
      ...(fields.length > 0 ? { fields } : {}),
      ...(typeof e.version === "string" ? { version: e.version } : {}),
      ...(typeof e.incidentId === "string" ? { incidentId: e.incidentId } : {}),
      ...(count(e.done) && count(e.total) ? { done: e.done, total: e.total } : {}),
    };
  };
  const items: Plan[] = [];
  for (const v of Array.isArray(r.items) ? r.items : []) {
    if (!v || typeof v !== "object") continue;
    const p = v as Partial<Plan>;
    if (typeof p.id !== "string" || !str(p.name) || !PLAN_STATUSES.includes(p.status as PlanStatus) || typeof p.updatedAt !== "string") continue;
    const t = p.triggered as Partial<PlanTrigger> | null | undefined;
    const triggered: PlanTrigger | null =
      t && typeof t === "object" && typeof t.since === "string" && p.status === "active"
        ? {
            since: t.since,
            by: str(t.by),
            byName: str(t.byName),
            ...(typeof t.incidentId === "string" ? { incidentId: t.incidentId } : {}),
            done: (Array.isArray(t.done) ? t.done : [])
              .filter((d): d is PlanActionDone => !!d && typeof d === "object" && typeof (d as PlanActionDone).id === "string" && typeof (d as PlanActionDone).at === "string")
              .map((d) => ({ id: d.id, at: d.at, by: str(d.by), byName: str(d.byName) })),
          }
        : null;
    const history = (Array.isArray(p.history) ? p.history : [])
      .map(event)
      .filter((e): e is PlanEvent => e !== null)
      .slice(-PLAN_LIMITS.history);
    items.push({
      id: p.id,
      name: str(p.name),
      version: str(p.version),
      ...restoreContent(p),
      status: p.status as PlanStatus,
      triggered,
      updatedAt: p.updatedAt,
      history,
      ...(p.seeded === true ? { seeded: true } : {}),
    });
  }
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { items, seq: Math.max(saved, ...items.map((p) => planNumber(p.id))) };
}
