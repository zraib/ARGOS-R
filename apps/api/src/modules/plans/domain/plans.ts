// ============================================================================
// IRIS — le registre des plans : les plans d'urgence de la station, leur cycle
// de vie et leur déclenchement
//
// Règles pures, sans NestJS ni stockage (ADR 0020).
//
// Un plan suit un cycle de vie : brouillon → en révision → en vigueur →
// expiré. Seul un plan EN VIGUEUR se déclenche ; un plan déclenché se lève
// avant de changer d'état ou d'être retiré. Le contenu d'un plan (nom, type,
// zone, version, note) se modifie en brouillon ou en révision : une version en
// vigueur est figée, on ouvre une révision pour la changer.
//
// Chaque geste s'inscrit dans l'historique du plan, avec son auteur et l'heure
// du serveur.
// ============================================================================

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
export type PlanField = "name" | "type" | "zone" | "version" | "note";
export const PLAN_FIELDS: readonly PlanField[] = ["name", "type", "zone", "version", "note"];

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
}

/** Un plan du registre. */
export interface Plan {
  /** « PL-<n> », attribué par le serveur. */
  id: string;
  name: string;
  /** Famille du plan (« Risque », « Spécialisé », « Contingence »…), en texte libre. */
  type: string;
  /** Territoire couvert (région, province, « National »). */
  zone: string;
  /** Version du document (« v4.2 »). */
  version: string;
  /** Note libre : objet, référence du document, service pilote ; peut être vide. */
  note: string;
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
  type: string;
  zone: string;
  version: string;
  note?: string;
}

/** Création : le contenu, et l'état de départ (brouillon par défaut). */
export interface NewPlanInput extends PlanInput {
  status?: string;
}

export const PLAN_LIMITS = {
  nameChars: 160,
  typeChars: 60,
  zoneChars: 120,
  versionChars: 20,
  noteChars: 1000,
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

/** Le contenu validé d'un plan. */
function contentOf(input: PlanInput): Pick<Plan, PlanField> {
  const name = clean(input.name);
  const type = clean(input.type);
  const zone = clean(input.zone);
  const version = clean(input.version);
  const note = cleanNote(input.note);
  if (!name) throw new PlanValidationError("Le nom du plan est requis.");
  if (!type) throw new PlanValidationError("Le type du plan est requis.");
  if (!zone) throw new PlanValidationError("La zone couverte est requise.");
  if (!version) throw new PlanValidationError("La version est requise.");
  if (name.length > PLAN_LIMITS.nameChars) throw new PlanValidationError(`Nom : ${PLAN_LIMITS.nameChars} caractères au plus.`);
  if (type.length > PLAN_LIMITS.typeChars) throw new PlanValidationError(`Type : ${PLAN_LIMITS.typeChars} caractères au plus.`);
  if (zone.length > PLAN_LIMITS.zoneChars) throw new PlanValidationError(`Zone : ${PLAN_LIMITS.zoneChars} caractères au plus.`);
  if (version.length > PLAN_LIMITS.versionChars) throw new PlanValidationError(`Version : ${PLAN_LIMITS.versionChars} caractères au plus.`);
  if (note.length > PLAN_LIMITS.noteChars) throw new PlanValidationError(`Note : ${PLAN_LIMITS.noteChars} caractères au plus.`);
  return { name, type, zone, version, note };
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
  const content = contentOf(input);
  if (plan.status === "active" || plan.status === "expired") {
    throw new PlanStateError(
      plan.status === "active"
        ? "Un plan en vigueur ne se modifie pas : ouvrez une révision."
        : "Un plan expiré ne se modifie pas : remettez-le en brouillon.",
    );
  }
  const fields = PLAN_FIELDS.filter((f) => content[f] !== plan[f]);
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
  const event: PlanEvent = { kind: "status", at, by: actor.username, byName: actor.name, status };
  return replaceAt(state, index, { ...plan, status, updatedAt: at, history: withEvent(plan.history, event) });
}

/** Déclenche ou lève un plan en vigueur. */
export function setPlanTriggered(state: PlansState, id: string, active: boolean, actor: PlanActor, at: string): PlansState {
  const index = find(state, id);
  const plan = state.items[index];
  if (active && plan.triggered) throw new PlanStateError("Le plan est déjà déclenché.");
  if (!active && !plan.triggered) throw new PlanStateError("Le plan n'est pas déclenché.");
  if (active && plan.status !== "active") throw new PlanStateError("Seul un plan en vigueur se déclenche.");
  const event: PlanEvent = { kind: active ? "triggered" : "stood_down", at, by: actor.username, byName: actor.name };
  return replaceAt(state, index, {
    ...plan,
    triggered: active ? { since: at, by: actor.username, byName: actor.name } : null,
    updatedAt: at,
    history: withEvent(plan.history, event),
  });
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

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restorePlansState(raw: unknown): PlansState {
  const base = emptyPlansState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<PlansState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const event = (v: unknown): PlanEvent | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<PlanEvent>;
    if (!PLAN_EVENT_KINDS.includes(e.kind as PlanEventKind) || typeof e.at !== "string") return null;
    const fields = Array.isArray(e.fields) ? e.fields.filter((f): f is PlanField => PLAN_FIELDS.includes(f)) : [];
    return {
      kind: e.kind as PlanEventKind,
      at: e.at,
      by: str(e.by),
      byName: str(e.byName),
      ...(PLAN_STATUSES.includes(e.status as PlanStatus) ? { status: e.status } : {}),
      ...(fields.length > 0 ? { fields } : {}),
      ...(typeof e.version === "string" ? { version: e.version } : {}),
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
        ? { since: t.since, by: str(t.by), byName: str(t.byName) }
        : null;
    const history = (Array.isArray(p.history) ? p.history : [])
      .map(event)
      .filter((e): e is PlanEvent => e !== null)
      .slice(-PLAN_LIMITS.history);
    items.push({
      id: p.id,
      name: str(p.name),
      type: str(p.type),
      zone: str(p.zone),
      version: str(p.version),
      note: str(p.note),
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
