// ============================================================================
// IRIS — le triage de masse : les points de tri, les fiches des victimes, leur
// catégorie START et leur parcours
//
// Règles pures, sans NestJS ni stockage (ADR 0021).
//
// Un point de tri (poste médical avancé, point de regroupement) s'ouvre et se
// ferme ; on n'y enregistre une victime que tant qu'il est ouvert. Chaque
// victime a une fiche : le numéro de l'étiquette accrochée sur elle (unique),
// sa catégorie START (rouge, jaune, vert, noir), le point où elle a été triée,
// et où elle en est de son parcours :
//
//   sur site → en évacuation → admise à l'hôpital
//          ↘ laissée libre après soins
//
// Une évacuation se lance vers une destination nommée ; elle peut être
// annulée (retour sur site). Une victime en catégorie noire (décès constaté)
// n'est ni évacuée ni laissée libre. Une victime admise ou laissée libre a
// quitté le dispositif de triage : sa fiche ne change plus.
//
// Chaque geste s'inscrit dans l'historique de la fiche, avec son auteur et
// l'heure du serveur.
// ============================================================================

/** Catégorie START : urgence absolue, urgence relative, blessé léger, décédé. */
export type TriageColor = "red" | "yellow" | "green" | "black";
export const TRIAGE_COLORS: readonly TriageColor[] = ["red", "yellow", "green", "black"];

/** Où en est la victime : sur site, en évacuation, admise à l'hôpital, laissée libre. */
export type TriageStage = "site" | "evacuating" | "hospital" | "released";
export const TRIAGE_STAGES: readonly TriageStage[] = ["site", "evacuating", "hospital", "released"];

/**
 * Passages permis :
 * - sur site → en évacuation (vers une destination) ou → laissée libre ;
 * - en évacuation → admise à l'hôpital, ou → sur site (évacuation annulée) ;
 * - admise, laissée libre : la victime a quitté le triage.
 */
export const STAGE_MOVES: Readonly<Record<TriageStage, readonly TriageStage[]>> = {
  site: ["evacuating", "released"],
  evacuating: ["hospital", "site"],
  hospital: [],
  released: [],
};

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface TriageActor {
  username: string;
  /** Nom affiché au moment du geste (grade et nom). */
  name: string;
}

/** Un point de tri. */
export interface TriagePoint {
  /** « TP-<n> », attribué par le serveur. */
  id: string;
  name: string;
  /** On y enregistre des victimes tant qu'il est ouvert. */
  open: boolean;
  /** Ouverture (ISO 8601, heure du serveur). */
  createdAt: string;
  by: string;
  byName: string;
  /** Dernier geste sur le point (ISO 8601). */
  updatedAt: string;
  /** Point de démonstration (retiré quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** Nature d'un geste de l'historique d'une fiche. */
export type TriageEventKind = "tagged" | "retriaged" | "moved";
export const TRIAGE_EVENT_KINDS: readonly TriageEventKind[] = ["tagged", "retriaged", "moved"];

/** Un geste sur une fiche. */
export interface TriageEvent {
  kind: TriageEventKind;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
  /** Catégorie posée (enregistrement, nouveau tri). */
  color?: TriageColor;
  /** Étape prise (déplacement). */
  stage?: TriageStage;
  /** Destination de l'évacuation (déplacement vers l'évacuation ou l'hôpital). */
  destination?: string;
}

/** La fiche d'une victime triée. */
export interface TriageVictim {
  /** « TV-<n> », attribué par le serveur. */
  id: string;
  /** Numéro de l'étiquette accrochée sur la victime (unique). */
  tag: string;
  color: TriageColor;
  /** Le point de tri où la victime a été enregistrée. */
  pointId: string;
  stage: TriageStage;
  /** Où elle est évacuée ou admise ; vide tant qu'elle est sur site. */
  destination: string;
  /** Observation libre (lésions, gestes faits) ; peut être vide. */
  note: string;
  /** Premier tri (ISO 8601, heure du serveur). */
  triagedAt: string;
  /** Dernier geste (ISO 8601). */
  updatedAt: string;
  /** Gestes, du plus ancien au plus récent. */
  history: TriageEvent[];
  /** Fiche de démonstration (retirée quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** L'état tenu par le module. */
export interface TriageState {
  points: TriagePoint[];
  victims: TriageVictim[];
  /** Compteurs des identifiants attribués (jamais réutilisés). */
  pointSeq: number;
  victimSeq: number;
}

/** Ce qu'on saisit pour enregistrer une victime. */
export interface NewVictimInput {
  tag: string;
  color: string;
  pointId: string;
  note?: string;
}

/** Un nouveau tri : la catégorie, et l'observation si elle change. */
export interface RetriageInput {
  color: string;
  note?: string;
}

/** Un déplacement : l'étape visée, et la destination pour une évacuation. */
export interface MoveInput {
  stage: string;
  destination?: string;
}

/** Ce qu'on change d'un point : son nom, son ouverture. */
export interface PointChange {
  name?: string;
  open?: boolean;
}

export const TRIAGE_LIMITS = {
  tagChars: 20,
  nameChars: 120,
  destinationChars: 120,
  noteChars: 300,
  /** Gestes gardés par fiche ; les plus anciens sortent au-delà (sauf l'enregistrement). */
  history: 30,
  /** Points de tri au plus. */
  points: 200,
  /** Fiches au plus. */
  victims: 20000,
} as const;

export function emptyTriageState(): TriageState {
  return { points: [], victims: [], pointSeq: 0, victimSeq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class TriageValidationError extends Error {}

/** Le point ou la fiche visé n'existe pas. */
export class TriageNotFoundError extends Error {}

/** Le geste n'a pas de sens dans l'état présent (point fermé, étiquette prise, étape finale…). */
export class TriageStateError extends Error {}

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** Une observation garde ses retours à la ligne, sans en empiler plus de deux. */
const cleanNote = (s: unknown) =>
  typeof s === "string" ? s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";

/** Clé de comparaison d'un nom ou d'une étiquette : la casse ne compte pas (« t-1042 » et « T-1042 » sont la même). */
export const tagKey = (tag: string) => clean(tag).toLocaleUpperCase("fr");

function colorOf(input: unknown): TriageColor {
  if (!TRIAGE_COLORS.includes(input as TriageColor)) throw new TriageValidationError("Catégorie attendue : red, yellow, green ou black.");
  return input as TriageColor;
}

function stageOf(input: unknown): TriageStage {
  if (!TRIAGE_STAGES.includes(input as TriageStage)) throw new TriageValidationError("Étape attendue : site, evacuating, hospital ou released.");
  return input as TriageStage;
}

function nameOf(input: unknown): string {
  const name = clean(input);
  if (!name) throw new TriageValidationError("Le nom du point de tri est requis.");
  if (name.length > TRIAGE_LIMITS.nameChars) throw new TriageValidationError(`Nom : ${TRIAGE_LIMITS.nameChars} caractères au plus.`);
  return name;
}

function noteOf(input: unknown): string {
  const note = cleanNote(input);
  if (note.length > TRIAGE_LIMITS.noteChars) throw new TriageValidationError(`Observation : ${TRIAGE_LIMITS.noteChars} caractères au plus.`);
  return note;
}

/**
 * Ajoute un geste à l'historique, dans sa limite. L'enregistrement reste
 * toujours en tête : c'est lui qui dit où et quand la victime a été triée.
 */
function withEvent(history: readonly TriageEvent[], event: TriageEvent): TriageEvent[] {
  const next = [...history, event];
  if (next.length <= TRIAGE_LIMITS.history) return next;
  const [first, ...rest] = next;
  return first.kind === "tagged" ? [first, ...rest.slice(rest.length - (TRIAGE_LIMITS.history - 1))] : next.slice(-TRIAGE_LIMITS.history);
}

function pointIndex(state: TriageState, id: string): number {
  const index = state.points.findIndex((p) => p.id === id);
  if (index < 0) throw new TriageNotFoundError(`Point de tri ${id} introuvable.`);
  return index;
}

function victimIndex(state: TriageState, id: string): number {
  const index = state.victims.findIndex((v) => v.id === id);
  if (index < 0) throw new TriageNotFoundError(`Fiche ${id} introuvable.`);
  return index;
}

function replaceVictim(state: TriageState, index: number, victim: TriageVictim): TriageState {
  const victims = [...state.victims];
  victims[index] = victim;
  return { ...state, victims };
}

/** Ouvre un point de tri. */
export function openPoint(state: TriageState, name: unknown, actor: TriageActor, at: string, id: string): TriageState {
  const label = nameOf(name);
  if (state.points.length >= TRIAGE_LIMITS.points) throw new TriageStateError(`${TRIAGE_LIMITS.points} points de tri au plus.`);
  if (state.points.some((p) => p.open && tagKey(p.name) === tagKey(label))) {
    throw new TriageStateError("Un point de tri ouvert porte déjà ce nom.");
  }
  const point: TriagePoint = { id, name: label, open: true, createdAt: at, by: actor.username, byName: actor.name, updatedAt: at };
  return { ...state, points: [...state.points, point] };
}

/**
 * Renomme, ferme ou rouvre un point. Rend l'état tel quel (même objet) si
 * rien ne change : il n'y a alors rien à inscrire.
 */
export function changePoint(state: TriageState, id: string, change: PointChange, at: string): TriageState {
  const index = pointIndex(state, id);
  const point = state.points[index];
  const name = change.name === undefined ? point.name : nameOf(change.name);
  const open = change.open === undefined ? point.open : change.open === true;
  if (name === point.name && open === point.open) return state;
  if (open && state.points.some((p) => p.id !== id && p.open && tagKey(p.name) === tagKey(name))) {
    throw new TriageStateError("Un point de tri ouvert porte déjà ce nom.");
  }
  const points = [...state.points];
  points[index] = { ...point, name, open, updatedAt: at };
  return { ...state, points };
}

/** Retire un point ouvert par erreur : seulement s'il n'a aucune fiche. */
export function removePoint(state: TriageState, id: string): TriageState {
  pointIndex(state, id);
  const n = state.victims.filter((v) => v.pointId === id).length;
  if (n > 0) throw new TriageStateError(`Le point a ${n} fiche${n > 1 ? "s" : ""} : fermez-le plutôt.`);
  return { ...state, points: state.points.filter((p) => p.id !== id) };
}

/** Enregistre une victime triée à un point ouvert. */
export function recordVictim(state: TriageState, input: NewVictimInput, actor: TriageActor, at: string, id: string): TriageState {
  const tag = clean(input.tag);
  if (!tag) throw new TriageValidationError("Le numéro d'étiquette est requis.");
  if (tag.length > TRIAGE_LIMITS.tagChars) throw new TriageValidationError(`Étiquette : ${TRIAGE_LIMITS.tagChars} caractères au plus.`);
  const color = colorOf(input.color);
  const note = noteOf(input.note);
  const point = state.points[pointIndex(state, clean(input.pointId))];
  if (!point.open) throw new TriageStateError(`Le point ${point.name} est fermé.`);
  if (state.victims.length >= TRIAGE_LIMITS.victims) throw new TriageStateError(`${TRIAGE_LIMITS.victims} fiches au plus.`);
  const taken = state.victims.find((v) => tagKey(v.tag) === tagKey(tag));
  if (taken) throw new TriageStateError(`L'étiquette ${taken.tag} est déjà enregistrée (${taken.id}).`);
  const victim: TriageVictim = {
    id,
    tag,
    color,
    pointId: point.id,
    stage: "site",
    destination: "",
    note,
    triagedAt: at,
    updatedAt: at,
    history: [{ kind: "tagged", at, by: actor.username, byName: actor.name, color }],
  };
  return { ...state, victims: [...state.victims, victim] };
}

/**
 * Un nouveau tri : la victime est réévaluée, sur site ou pendant son
 * évacuation. La même catégorie se confirme (le geste compte : il dit quand la
 * victime a été revue). Une victime admise ou laissée libre ne se retrie plus.
 */
export function retriageVictim(state: TriageState, id: string, input: RetriageInput, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  const color = colorOf(input.color);
  const note = input.note === undefined ? victim.note : noteOf(input.note);
  if (victim.stage === "hospital" || victim.stage === "released") {
    throw new TriageStateError(victim.stage === "hospital" ? "La victime est admise : l'hôpital la prend en charge." : "La victime a été laissée libre.");
  }
  if (color === "black" && victim.stage === "evacuating") {
    throw new TriageStateError("Un décès en cours d'évacuation : ramenez d'abord la victime sur site.");
  }
  const event: TriageEvent = { kind: "retriaged", at, by: actor.username, byName: actor.name, color };
  return replaceVictim(state, index, { ...victim, color, note, updatedAt: at, history: withEvent(victim.history, event) });
}

/** Fait avancer (ou revenir) une victime dans son parcours. */
export function moveVictim(state: TriageState, id: string, input: MoveInput, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  const stage = stageOf(input.stage);
  const asked = clean(input.destination);
  if (asked.length > TRIAGE_LIMITS.destinationChars) {
    throw new TriageValidationError(`Destination : ${TRIAGE_LIMITS.destinationChars} caractères au plus.`);
  }
  if (victim.stage === stage) throw new TriageStateError("La victime est déjà à cette étape.");
  if (!STAGE_MOVES[victim.stage].includes(stage)) throw new TriageStateError(`Passage impossible : ${victim.stage} → ${stage}.`);
  if (victim.color === "black") throw new TriageStateError("Un décès constaté ne quitte pas le point de tri par ce registre.");
  let destination: string;
  if (stage === "evacuating") {
    if (!asked) throw new TriageValidationError("Une évacuation se lance vers une destination nommée.");
    destination = asked;
  } else if (stage === "hospital") {
    // L'admission confirme la destination, ou la corrige (déroutement).
    destination = asked || victim.destination;
  } else {
    // Retour sur site, sortie : plus de destination.
    destination = "";
  }
  const event: TriageEvent = {
    kind: "moved",
    at,
    by: actor.username,
    byName: actor.name,
    stage,
    ...(destination ? { destination } : {}),
  };
  return replaceVictim(state, index, { ...victim, stage, destination, updatedAt: at, history: withEvent(victim.history, event) });
}

/** Retire une fiche (saisie en double, erreur d'étiquette). */
export function removeVictim(state: TriageState, id: string): TriageState {
  victimIndex(state, id);
  return { ...state, victims: state.victims.filter((v) => v.id !== id) };
}

/** Numéro d'un identifiant « TP-<n> » ou « TV-<n> » (0 s'il n'en a pas). */
export function triageNumber(id: string): number {
  return Number(/^T[PV]-(\d+)$/.exec(id)?.[1] ?? 0);
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restoreTriageState(raw: unknown): TriageState {
  const base = emptyTriageState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<TriageState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const points: TriagePoint[] = [];
  for (const v of Array.isArray(r.points) ? r.points : []) {
    if (!v || typeof v !== "object") continue;
    const p = v as Partial<TriagePoint>;
    if (typeof p.id !== "string" || !str(p.name) || typeof p.createdAt !== "string") continue;
    if (points.some((x) => x.id === p.id)) continue;
    points.push({
      id: p.id,
      name: str(p.name),
      open: p.open === true,
      createdAt: p.createdAt,
      by: str(p.by),
      byName: str(p.byName),
      updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : p.createdAt,
      ...(p.seeded === true ? { seeded: true } : {}),
    });
  }
  const event = (v: unknown): TriageEvent | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<TriageEvent>;
    if (!TRIAGE_EVENT_KINDS.includes(e.kind as TriageEventKind) || typeof e.at !== "string") return null;
    return {
      kind: e.kind as TriageEventKind,
      at: e.at,
      by: str(e.by),
      byName: str(e.byName),
      ...(TRIAGE_COLORS.includes(e.color as TriageColor) ? { color: e.color } : {}),
      ...(TRIAGE_STAGES.includes(e.stage as TriageStage) ? { stage: e.stage } : {}),
      ...(typeof e.destination === "string" && e.destination ? { destination: e.destination } : {}),
    };
  };
  const victims: TriageVictim[] = [];
  const tags = new Set<string>();
  for (const v of Array.isArray(r.victims) ? r.victims : []) {
    if (!v || typeof v !== "object") continue;
    const x = v as Partial<TriageVictim>;
    if (
      typeof x.id !== "string" ||
      !str(x.tag) ||
      !TRIAGE_COLORS.includes(x.color as TriageColor) ||
      !TRIAGE_STAGES.includes(x.stage as TriageStage) ||
      !points.some((p) => p.id === x.pointId) ||
      typeof x.triagedAt !== "string"
    ) {
      continue;
    }
    // Une étiquette en double (fichier retouché à la main) : la première tient.
    const key = tagKey(str(x.tag));
    if (tags.has(key) || victims.some((y) => y.id === x.id)) continue;
    tags.add(key);
    const history = (Array.isArray(x.history) ? x.history : [])
      .map(event)
      .filter((e): e is TriageEvent => e !== null)
      .slice(-TRIAGE_LIMITS.history);
    victims.push({
      id: x.id,
      tag: str(x.tag),
      color: x.color as TriageColor,
      pointId: x.pointId as string,
      stage: x.stage as TriageStage,
      destination: x.stage === "site" || x.stage === "released" ? "" : str(x.destination),
      note: str(x.note),
      triagedAt: x.triagedAt,
      updatedAt: typeof x.updatedAt === "string" ? x.updatedAt : x.triagedAt,
      history,
      ...(x.seeded === true ? { seeded: true } : {}),
    });
  }
  // Les compteurs ne repartent jamais sous un identifiant déjà attribué.
  const seq = (saved: unknown, ids: string[]) =>
    Math.max(typeof saved === "number" && Number.isFinite(saved) && saved >= 0 ? Math.floor(saved) : 0, ...ids.map(triageNumber));
  return {
    points,
    victims,
    pointSeq: seq(r.pointSeq, points.map((p) => p.id)),
    victimSeq: seq(r.victimSeq, victims.map((v) => v.id)),
  };
}
