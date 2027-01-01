// ============================================================================
// IRIS — les formulaires ICS : les documents de commandement d'une opération
//
// Règles pures, sans NestJS ni stockage (ADR 0022).
//
// Un formulaire ICS appartient à UN incident et à une période opérationnelle.
// Sa nature (201 briefing, 202 objectifs, 203 organisation, 204 affectations,
// 205 communications, 206 plan médical, 209 résumé de situation, 214 journal
// d'activité) fixe ses rubriques, chacune un texte libre.
//
// Il suit un circuit court : brouillon → en révision → approuvé. Le contenu
// (période, rubriques) se modifie en brouillon ou en révision ; un formulaire
// approuvé est figé. Pour le corriger, on le rouvre en révision : l'approbation
// s'efface, l'historique la garde.
//
// On approuve à deux (ADR 0093) : celui qui a soumis un formulaire ne l'approuve
// pas. Renvoyer à un autre ce qu'il a soumis se motive : sans la raison, il ne
// saurait pas quoi corriger.
// ============================================================================

/** Nature du formulaire, par son numéro ICS. */
export type IcsKind = "201" | "202" | "203" | "204" | "205" | "206" | "209" | "214";
export const ICS_KINDS: readonly IcsKind[] = ["201", "202", "203", "204", "205", "206", "209", "214"];

/**
 * Les rubriques de chaque nature, dans l'ordre du formulaire papier :
 * - 201 briefing : situation, objectifs initiaux, actions, organisation, moyens ;
 * - 202 objectifs : objectifs de la période, orientations du commandement, météo, sécurité ;
 * - 203 organisation : commandement, chefs de section, branches et divisions ;
 * - 204 affectations : division ou groupe, moyens, missions, consignes, liaisons ;
 * - 205 communications : canaux, consignes radio ;
 * - 206 plan médical : postes médicaux, transport sanitaire, hôpitaux, procédure ;
 * - 209 résumé : situation, bilan humain, menaces, moyens engagés, perspectives ;
 * - 214 journal : unité ou poste, activités.
 */
export const ICS_SECTIONS: Readonly<Record<IcsKind, readonly string[]>> = {
  "201": ["situation", "objectives", "actions", "organization", "resources"],
  "202": ["objectives", "emphasis", "weather", "safety"],
  "203": ["command", "general", "branches"],
  "204": ["division", "resources", "work", "instructions", "communications"],
  "205": ["channels", "instructions"],
  "206": ["aid", "transport", "hospitals", "procedures"],
  "209": ["summary", "casualties", "threats", "resources", "outlook"],
  "214": ["unit", "activities"],
};

/** Où en est le formulaire : brouillon, en révision, approuvé. */
export type IcsStatus = "draft" | "review" | "approved";
export const ICS_STATUSES: readonly IcsStatus[] = ["draft", "review", "approved"];

/**
 * Passages permis d'un état à l'autre :
 * - brouillon → révision (soumis à l'approbation) ;
 * - révision → approuvé, ou → brouillon (renvoyé au rédacteur) ;
 * - approuvé → révision (rouvert pour correction).
 */
export const ICS_TRANSITIONS: Readonly<Record<IcsStatus, readonly IcsStatus[]>> = {
  draft: ["review"],
  review: ["approved", "draft"],
  approved: ["review"],
};

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface IcsActor {
  username: string;
  /** Nom affiché au moment du geste (grade et nom). */
  name: string;
}

/** Qui a approuvé le formulaire, et quand. */
export interface IcsApproval {
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
}

/** Nature d'un geste de l'historique. */
export type IcsEventKind = "created" | "edited" | "status";
export const ICS_EVENT_KINDS: readonly IcsEventKind[] = ["created", "edited", "status"];

/** Un geste sur le formulaire. */
export interface IcsEvent {
  kind: IcsEventKind;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
  /** État pris (changement d'état). */
  status?: IcsStatus;
  /** Ce qui a changé (modification) : « period » ou le nom d'une rubrique. */
  fields?: string[];
  /** Pourquoi le formulaire est renvoyé en brouillon. */
  note?: string;
}

/** Un formulaire ICS. */
export interface IcsForm {
  /** « FI-<n> », attribué par le serveur. */
  id: string;
  kind: IcsKind;
  /** L'incident que le formulaire documente. */
  incidentId: string;
  /** Période opérationnelle (« J0 07:00 → 19:00 »), en texte libre ; peut être vide. */
  period: string;
  /** Les rubriques de sa nature, toutes présentes (vides si rien n'est écrit). */
  sections: Record<string, string>;
  status: IcsStatus;
  /** L'approbation en cours ; null tant que le formulaire n'est pas approuvé. */
  approved: IcsApproval | null;
  /** Création (ISO 8601) et rédacteur. */
  createdAt: string;
  by: string;
  byName: string;
  /** Dernier geste (ISO 8601). */
  updatedAt: string;
  /** Gestes, du plus ancien au plus récent. */
  history: IcsEvent[];
  /** Formulaire de démonstration (retiré quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** L'état tenu par le module. */
export interface IcsState {
  forms: IcsForm[];
  /** Compteur des identifiants attribués (jamais réutilisés). */
  seq: number;
}

/** Création : nature, incident, et ce qu'on sait déjà écrire. */
export interface NewIcsFormInput {
  kind: string;
  incidentId: string;
  period?: string;
  sections?: Record<string, unknown>;
}

/** Modification : la période et/ou les rubriques données ; le reste ne change pas. */
export interface IcsContentInput {
  period?: string;
  sections?: Record<string, unknown>;
}

export const ICS_LIMITS = {
  periodChars: 80,
  sectionChars: 4000,
  noteChars: 400,
  /** Gestes gardés par formulaire ; les plus anciens sortent au-delà (sauf la création). */
  history: 30,
  /** Formulaires au plus sur la station. */
  forms: 5000,
} as const;

export function emptyIcsState(): IcsState {
  return { forms: [], seq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class IcsValidationError extends Error {}

/** Le formulaire (ou l'incident) visé n'existe pas. */
export class IcsNotFoundError extends Error {}

/** Le geste n'a pas de sens dans l'état présent du formulaire. */
export class IcsStateError extends Error {}

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** Un texte de rubrique garde ses retours à la ligne, sans en empiler plus de deux. */
const cleanText = (s: unknown) =>
  typeof s === "string" ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";

function kindOf(input: unknown): IcsKind {
  if (!ICS_KINDS.includes(input as IcsKind)) throw new IcsValidationError(`Nature attendue : ${ICS_KINDS.join(", ")}.`);
  return input as IcsKind;
}

function statusOf(input: unknown): IcsStatus {
  if (!ICS_STATUSES.includes(input as IcsStatus)) throw new IcsValidationError("État attendu : draft, review ou approved.");
  return input as IcsStatus;
}

function periodOf(input: unknown): string {
  if (input !== undefined && typeof input !== "string") throw new IcsValidationError("La période est un texte.");
  const period = clean(input);
  if (period.length > ICS_LIMITS.periodChars) throw new IcsValidationError(`Période : ${ICS_LIMITS.periodChars} caractères au plus.`);
  return period;
}

/** Les rubriques données, nettoyées ; une rubrique étrangère à cette nature est refusée. */
function sectionsOf(kind: IcsKind, input: Record<string, unknown> | undefined): Record<string, string> {
  if (input === undefined) return {};
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new IcsValidationError("Les rubriques forment un objet.");
  const allowed = ICS_SECTIONS[kind];
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!allowed.includes(key)) throw new IcsValidationError(`Rubrique inconnue du formulaire ICS ${kind} : ${key}.`);
    if (typeof value !== "string") throw new IcsValidationError(`Rubrique ${key} : un texte est attendu.`);
    const text = cleanText(value);
    if (text.length > ICS_LIMITS.sectionChars) throw new IcsValidationError(`Rubrique ${key} : ${ICS_LIMITS.sectionChars} caractères au plus.`);
    out[key] = text;
  }
  return out;
}

/** Toutes les rubriques de la nature, vides par défaut. */
export function blankSections(kind: IcsKind): Record<string, string> {
  return Object.fromEntries(ICS_SECTIONS[kind].map((s) => [s, ""]));
}

/**
 * Ajoute un geste à l'historique, dans sa limite. La création reste toujours
 * en tête : c'est elle qui dit qui a ouvert le formulaire.
 */
function withEvent(history: readonly IcsEvent[], event: IcsEvent): IcsEvent[] {
  const next = [...history, event];
  if (next.length <= ICS_LIMITS.history) return next;
  const [first, ...rest] = next;
  return first.kind === "created" ? [first, ...rest.slice(rest.length - (ICS_LIMITS.history - 1))] : next.slice(-ICS_LIMITS.history);
}

function find(state: IcsState, id: string): number {
  const index = state.forms.findIndex((f) => f.id === id);
  if (index < 0) throw new IcsNotFoundError(`Formulaire ${id} introuvable.`);
  return index;
}

function replaceAt(state: IcsState, index: number, form: IcsForm): IcsState {
  const forms = [...state.forms];
  forms[index] = form;
  return { ...state, forms };
}

/**
 * Ouvre un formulaire, en brouillon. L'incident a été vérifié par le cas
 * d'usage (il existe, et le compte le voit) : le domaine ne connaît pas les
 * incidents.
 */
export function createForm(state: IcsState, input: NewIcsFormInput, actor: IcsActor, at: string, id: string): IcsState {
  const kind = kindOf(input.kind);
  const incidentId = clean(input.incidentId);
  if (!incidentId) throw new IcsValidationError("L'incident est requis.");
  const period = periodOf(input.period);
  const sections = { ...blankSections(kind), ...sectionsOf(kind, input.sections) };
  if (state.forms.length >= ICS_LIMITS.forms) throw new IcsStateError(`La station tient ${ICS_LIMITS.forms} formulaires au plus.`);
  const form: IcsForm = {
    id,
    kind,
    incidentId,
    period,
    sections,
    status: "draft",
    approved: null,
    createdAt: at,
    by: actor.username,
    byName: actor.name,
    updatedAt: at,
    history: [{ kind: "created", at, by: actor.username, byName: actor.name, status: "draft" }],
  };
  return { ...state, forms: [...state.forms, form] };
}

/**
 * Modifie la période et/ou des rubriques d'un formulaire en brouillon ou en
 * révision. Rend l'état tel quel (même objet) si rien ne change : il n'y a
 * alors rien à inscrire.
 */
export function editForm(state: IcsState, id: string, input: IcsContentInput, actor: IcsActor, at: string): IcsState {
  const index = find(state, id);
  const form = state.forms[index];
  if (form.status === "approved") throw new IcsStateError("Un formulaire approuvé ne se modifie pas : rouvrez-le en révision.");
  const period = input.period === undefined ? form.period : periodOf(input.period);
  const given = sectionsOf(form.kind, input.sections);
  const sections = { ...form.sections, ...given };
  const fields = [
    ...(period !== form.period ? ["period"] : []),
    ...ICS_SECTIONS[form.kind].filter((s) => sections[s] !== form.sections[s]),
  ];
  if (fields.length === 0) return state;
  const event: IcsEvent = { kind: "edited", at, by: actor.username, byName: actor.name, fields };
  return replaceAt(state, index, { ...form, period, sections, updatedAt: at, history: withEvent(form.history, event) });
}

/** L'état d'un formulaire tel qu'on le dit. */
const STATUS_WORDS: Record<IcsStatus, string> = { draft: "brouillon", review: "en révision", approved: "approuvé" };

/** Un 204 et un 214 s'ouvrent sur le nom de la zone ou du poste : seul, il ne dit rien. */
const TITLED: readonly IcsKind[] = ["204", "214"];
/** Le formulaire porte au moins une rubrique écrite. */
const written = (form: Pick<IcsForm, "kind" | "sections">): boolean =>
  ICS_SECTIONS[form.kind].slice(TITLED.includes(form.kind) ? 1 : 0).some((k) => (form.sections[k] ?? "").trim() !== "");

/** Qui a soumis le formulaire en révision ; personne s'il n'y est pas. */
export function submitterOf(form: Pick<IcsForm, "status" | "history">): IcsActor | undefined {
  const last = form.status === "review" ? [...form.history].reverse().find((e) => e.status === "review") : undefined;
  return last && { username: last.by, name: last.byName };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Les états où ce compte peut faire passer le formulaire, à l'instant. */
export function nextStatuses(form: Pick<IcsForm, "kind" | "status" | "history" | "sections">, username: string): IcsStatus[] {
  const submitter = submitterOf(form);
  return ICS_TRANSITIONS[form.status].filter((to) => (to === "approved" ? !submitter || !same(submitter.username, username) : form.status !== "draft" || written(form)));
}

/** Fait passer un formulaire d'un état à un autre, selon les passages permis. */
export function setFormStatus(state: IcsState, id: string, to: unknown, actor: IcsActor, at: string, why?: unknown): IcsState {
  const index = find(state, id);
  const form = state.forms[index];
  const status = statusOf(to);
  if (form.status === status) throw new IcsStateError("Le formulaire est déjà dans cet état.");
  if (!ICS_TRANSITIONS[form.status].includes(status)) {
    throw new IcsStateError(`Passage impossible : ${STATUS_WORDS[form.status]} → ${STATUS_WORDS[status]}.`);
  }
  const submitter = submitterOf(form);
  const own = !!submitter && same(submitter.username, actor.username);
  if (form.status === "draft" && !written(form)) throw new IcsStateError("Écrivez au moins une rubrique avant de soumettre le formulaire.");
  if (status === "approved" && own) throw new IcsStateError("Vous avez soumis ce formulaire : un autre officier l'approuve.");
  const note = status === "draft" ? cleanText(why) : "";
  if (note.length > ICS_LIMITS.noteChars) throw new IcsValidationError(`Motif : ${ICS_LIMITS.noteChars} caractères au plus.`);
  if (status === "draft" && !own && !note) throw new IcsValidationError("Dites pourquoi vous renvoyez ce formulaire.");
  const event: IcsEvent = { kind: "status", at, by: actor.username, byName: actor.name, status, ...(note ? { note } : {}) };
  return replaceAt(state, index, {
    ...form,
    status,
    approved: status === "approved" ? { at, by: actor.username, byName: actor.name } : null,
    updatedAt: at,
    history: withEvent(form.history, event),
  });
}

/** Retire un formulaire (ouvert en double, ou par erreur). */
export function removeForm(state: IcsState, id: string): IcsState {
  find(state, id);
  return { ...state, forms: state.forms.filter((f) => f.id !== id) };
}

/** Retire les formulaires d'un incident supprimé ; rend le nombre retiré. */
export function removeIncidentForms(state: IcsState, incidentId: string): { state: IcsState; removed: number } {
  const forms = state.forms.filter((f) => f.incidentId !== incidentId);
  return { state: forms.length === state.forms.length ? state : { ...state, forms }, removed: state.forms.length - forms.length };
}

/** Numéro d'un identifiant « FI-<n> » (0 s'il n'en a pas). */
export function formNumber(id: string): number {
  return Number(/^FI-(\d+)$/.exec(id)?.[1] ?? 0);
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restoreIcsState(raw: unknown): IcsState {
  const base = emptyIcsState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<IcsState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const event = (v: unknown): IcsEvent | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<IcsEvent>;
    if (!ICS_EVENT_KINDS.includes(e.kind as IcsEventKind) || typeof e.at !== "string") return null;
    const fields = Array.isArray(e.fields) ? e.fields.filter((f): f is string => typeof f === "string") : [];
    return {
      kind: e.kind as IcsEventKind,
      at: e.at,
      by: str(e.by),
      byName: str(e.byName),
      ...(ICS_STATUSES.includes(e.status as IcsStatus) ? { status: e.status } : {}),
      ...(fields.length > 0 ? { fields } : {}),
      ...(typeof e.note === "string" && e.note ? { note: e.note } : {}),
    };
  };
  const forms: IcsForm[] = [];
  const seen = new Set<string>();
  for (const v of Array.isArray(r.forms) ? r.forms : []) {
    if (!v || typeof v !== "object") continue;
    const f = v as Partial<IcsForm>;
    if (typeof f.id !== "string" || seen.has(f.id) || !ICS_KINDS.includes(f.kind as IcsKind) || !str(f.incidentId)) continue;
    if (!ICS_STATUSES.includes(f.status as IcsStatus) || typeof f.createdAt !== "string" || typeof f.updatedAt !== "string") continue;
    const kind = f.kind as IcsKind;
    const saved = f.sections && typeof f.sections === "object" ? (f.sections as Record<string, unknown>) : {};
    const sections = Object.fromEntries(ICS_SECTIONS[kind].map((s) => [s, str(saved[s])]));
    const a = f.approved as Partial<IcsApproval> | null | undefined;
    const approved: IcsApproval | null =
      f.status === "approved" && a && typeof a === "object" && typeof a.at === "string" ? { at: a.at, by: str(a.by), byName: str(a.byName) } : null;
    const history = (Array.isArray(f.history) ? f.history : [])
      .map(event)
      .filter((e): e is IcsEvent => e !== null)
      .slice(-ICS_LIMITS.history);
    seen.add(f.id);
    forms.push({
      id: f.id,
      kind,
      incidentId: str(f.incidentId),
      period: str(f.period),
      sections,
      status: f.status as IcsStatus,
      approved,
      createdAt: f.createdAt,
      by: str(f.by),
      byName: str(f.byName),
      updatedAt: f.updatedAt,
      history,
      ...(f.seeded === true ? { seeded: true } : {}),
    });
  }
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { forms, seq: Math.max(saved, ...forms.map((f) => formNumber(f.id))) };
}
