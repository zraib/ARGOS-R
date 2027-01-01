// ============================================================================
// IRIS — le triage de masse : les points de tri, les fiches des victimes, leur
// catégorie START et leur parcours
//
// Règles pures, sans NestJS ni stockage (ADR 0021).
//
// Un point de tri (poste médical avancé, point de regroupement) sert un
// incident, ou reçoit les arrivées d'un hôpital de campagne. On n'y enregistre
// une victime que tant qu'il est ouvert. Chaque victime a une fiche : le numéro
// de l'étiquette accrochée sur elle (unique), sa catégorie START (rouge, jaune,
// vert, noir), le point où elle a été triée, et où elle en est de son parcours :
//
//   sur site → en évacuation → admise à l'hôpital
//          ↘ laissée libre après soins
//
// Personne ne part sans lit (ADR 0048) : on demande un lit à un établissement,
// qui le réserve ou refuse en disant pourquoi ; la victime part une fois le lit
// réservé. À l'entrée d'un hôpital de campagne, elle peut être admise sur place,
// puis repartir de là vers un autre établissement. Une victime en catégorie
// noire (décès constaté) n'est ni évacuée ni laissée libre.
//
// Chaque geste s'inscrit dans l'historique de la fiche, avec son auteur et
// l'heure du serveur.
// ============================================================================

/** Catégorie START : urgence absolue, urgence relative, blessé léger, décédé. */
export type TriageColor = "red" | "yellow" | "green" | "black";
export const TRIAGE_COLORS: readonly TriageColor[] = ["red", "yellow", "green", "black"];

/** Où en est la victime : sur site, en évacuation, admise à l'hôpital, laissée libre ; morte, confiée à une morgue. */
export type TriageStage = "site" | "evacuating" | "hospital" | "released" | "morgue";
export const TRIAGE_STAGES: readonly TriageStage[] = ["site", "evacuating", "hospital", "released", "morgue"];

/**
 * Les déplacements : partir vers le lit réservé, arriver, revenir d'où l'on est
 * parti, être admise sur place (hôpital de campagne), être laissée libre.
 */
export const TRIAGE_MOVES = ["depart", "arrive", "return", "admit", "release"] as const;
export type TriageMove = (typeof TRIAGE_MOVES)[number];

/** Les établissements qui reçoivent des blessés. */
export const BED_SITE_KINDS = ["hospital", "field_hospital"] as const;
export type BedSiteKind = (typeof BED_SITE_KINDS)[number];

export interface SiteRef {
  kind: BedSiteKind;
  id: string;
  nom: string;
}

/** Le lit demandé pour une victime : en attente d'une réponse, ou réservé. */
export interface BedRequest extends SiteRef {
  state: "asked" | "reserved";
  /** La demande (ISO 8601, heure du serveur) et son auteur. */
  at: string;
  by: string;
  byName: string;
  answeredAt?: string;
  /** Qui a réservé ; absent quand personne n'y répond dans IRIS et que le lit est pris sur sa dernière déclaration. */
  answeredByName?: string;
}

/** La morgue à qui le corps est confié, et le dossier ouvert là-bas (ADR 0070). */
export interface EntrustedBody {
  id: string;
  nom: string;
  recordId: string;
}

/** Un établissement qui n'a pas pu recevoir la victime. */
export interface BedRefusal extends SiteRef {
  reason: string;
  at: string;
  byName: string;
}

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
  /** L'incident que le point sert. Absent sur les points d'avant l'ADR 0048. */
  incidentId?: string;
  /** L'hôpital de campagne dont le point trie les arrivées. */
  fieldHospitalId?: string;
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
export const TRIAGE_EVENT_KINDS = ["tagged", "retriaged", "moved", "bed_asked", "bed_reserved", "bed_refused", "bed_cancelled"] as const;
export type TriageEventKind = (typeof TRIAGE_EVENT_KINDS)[number];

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
  /** L'établissement visé, demandé ou rejoint. */
  destination?: string;
  /** Pourquoi un établissement ne peut pas recevoir. */
  reason?: string;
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
  /** La victime est un militaire : elle va d'abord vers un hôpital militaire. */
  military?: boolean;
  /** Le service dont elle a besoin (clé des spécialités de soins). */
  specialty?: string;
  bed?: BedRequest;
  /** Les établissements qui ont refusé, du plus ancien au plus récent. */
  refusals?: BedRefusal[];
  /** L'établissement où elle est admise, ou d'où elle repart. */
  admitted?: SiteRef;
  /** Morte : la morgue qui reçoit le corps. */
  body?: EntrustedBody;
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

/** Ce qu'on saisit pour ouvrir un point : son nom, et ce qu'il sert. */
export interface NewPointInput {
  name: string;
  incidentId?: string;
  fieldHospitalId?: string;
}

/** Ce qu'on saisit pour enregistrer une victime. */
export interface NewVictimInput {
  tag: string;
  color: string;
  pointId: string;
  note?: string;
  military?: boolean;
  specialty?: string;
}

/** Un nouveau tri : la catégorie ; l'observation et le service demandé s'ils changent. */
export interface RetriageInput {
  color: string;
  note?: string;
  specialty?: string;
}

/** Un établissement tel qu'on lui demande un lit. */
export interface AskedSite extends SiteRef {
  /** Lits libres : ni occupés, ni réservés. */
  free: number;
  /** Un responsable y répond dans IRIS ; sinon le lit se prend sur sa dernière déclaration. */
  answers: boolean;
}

/** La réponse d'un établissement. */
export interface BedAnswer {
  accept: boolean;
  reason?: string;
}

/** Ce qu'on change d'un point : son nom, son ouverture. */
export interface PointChange {
  name?: string;
  open?: boolean;
}

export const TRIAGE_LIMITS = {
  tagChars: 20,
  nameChars: 120,
  noteChars: 300,
  reasonChars: 200,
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

/** Le compte lit ce point ou cette fiche, mais ne les tient pas. */
export class TriageAccessError extends Error {}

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

/** Ouvre un point de tri pour un incident, ou à l'entrée d'un hôpital de campagne. */
export function openPoint(state: TriageState, input: NewPointInput, actor: TriageActor, at: string, id: string): TriageState {
  const label = nameOf(input.name);
  const incidentId = clean(input.incidentId);
  const fieldHospitalId = clean(input.fieldHospitalId);
  if (!incidentId && !fieldHospitalId) throw new TriageValidationError("Dites ce que sert le point : un incident, ou l'entrée d'un hôpital de campagne.");
  if (state.points.length >= TRIAGE_LIMITS.points) throw new TriageStateError(`${TRIAGE_LIMITS.points} points de tri au plus.`);
  if (state.points.some((p) => p.open && tagKey(p.name) === tagKey(label))) {
    throw new TriageStateError("Un point de tri ouvert porte déjà ce nom.");
  }
  const point: TriagePoint = {
    id,
    name: label,
    open: true,
    ...(incidentId ? { incidentId } : {}),
    ...(fieldHospitalId ? { fieldHospitalId } : {}),
    createdAt: at,
    by: actor.username,
    byName: actor.name,
    updatedAt: at,
  };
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
    ...(input.military === true ? { military: true } : {}),
    ...(clean(input.specialty) ? { specialty: clean(input.specialty) } : {}),
    history: [{ kind: "tagged", at, by: actor.username, byName: actor.name, color }],
  };
  return { ...state, victims: [...state.victims, victim] };
}

/** La victime est soignée dans un hôpital de campagne : elle peut y être revue, en sortir ou en repartir. */
export const inFieldHospital = (v: Pick<TriageVictim, "stage" | "admitted">) => v.stage === "hospital" && v.admitted?.kind === "field_hospital";

/** Une évacuation peut se préparer : sur site, ou depuis un hôpital de campagne. */
const mayLeave = (v: TriageVictim) => v.stage === "site" || inFieldHospital(v);

const sameSite = (a: Pick<SiteRef, "kind" | "id"> | undefined, b: Pick<SiteRef, "kind" | "id">) => a?.kind === b.kind && a.id === b.id;

/** Les déplacements possibles d'une victime. `entry` : son point est l'entrée d'un hôpital de campagne. */
export function movesOf(v: TriageVictim, entry: boolean): TriageMove[] {
  if (v.color === "black") return [];
  const reserved = v.bed?.state === "reserved";
  if (v.stage === "site") return [...(reserved ? (["depart"] as const) : []), ...(entry && !v.bed ? (["admit"] as const) : []), "release"];
  if (inFieldHospital(v)) return [...(reserved ? (["depart"] as const) : []), "release"];
  if (v.stage === "evacuating") return [...(reserved || (!v.bed && v.destination) ? (["arrive"] as const) : []), "return"];
  return [];
}

/** Un lit peut se demander : pour partir, ou en route quand l'établissement prévu ne peut plus recevoir. */
export const mayAskBed = (v: TriageVictim) => v.color !== "black" && (mayLeave(v) || v.stage === "evacuating");

/** Le lit quitte la fiche ; en route, la destination s'en va avec lui. */
function withoutBed(v: TriageVictim): TriageVictim {
  const { bed: _bed, ...rest } = v;
  return v.stage === "evacuating" ? { ...rest, destination: "" } : rest;
}

const signed = (kind: TriageEventKind, actor: TriageActor, at: string, extra: Partial<TriageEvent> = {}): TriageEvent => ({
  kind,
  at,
  by: actor.username,
  byName: actor.name,
  ...extra,
});

/**
 * Un nouveau tri : la victime est réévaluée tant qu'elle n'est pas arrivée dans
 * un hôpital. La même catégorie se confirme (le geste compte : il dit quand la
 * victime a été revue). Un décès rend le lit qui était demandé ou réservé.
 */
export function retriageVictim(state: TriageState, id: string, input: RetriageInput, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  const color = colorOf(input.color);
  const note = input.note === undefined ? victim.note : noteOf(input.note);
  const { specialty: before, ...rest } = victim;
  const specialty = input.specialty === undefined ? before : clean(input.specialty);
  if (victim.stage === "morgue") throw new TriageStateError("Le corps est confié à une morgue.");
  if (victim.stage === "released" || (victim.stage === "hospital" && !inFieldHospital(victim))) {
    throw new TriageStateError(victim.stage === "hospital" ? "La victime est admise : l'hôpital la prend en charge." : "La victime a été laissée libre.");
  }
  if (color === "black" && victim.stage === "evacuating") {
    throw new TriageStateError("Un décès en cours d'évacuation : ramenez d'abord la victime.");
  }
  const next: TriageVictim = { ...rest, ...(specialty ? { specialty } : {}), color, note, updatedAt: at };
  const history = withEvent(victim.history, signed("retriaged", actor, at, { color }));
  if (color !== "black" || !victim.bed) return replaceVictim(state, index, { ...next, history });
  return replaceVictim(state, index, { ...withoutBed(next), history: withEvent(history, signed("bed_cancelled", actor, at, { destination: victim.bed.nom })) });
}

/**
 * Demande un lit pour la victime. Une demande sans réponse se remplace : on
 * n'attend pas un établissement qui se tait. Là où personne ne répond dans
 * IRIS, le lit est réservé tout de suite, sur sa dernière déclaration.
 */
export function askBed(state: TriageState, id: string, site: AskedSite, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  if (victim.color === "black") throw new TriageStateError("Un décès constaté ne s'évacue pas vers un hôpital.");
  if (!mayAskBed(victim)) throw new TriageStateError("Cette victime a quitté le dispositif.");
  if (sameSite(victim.admitted, site)) throw new TriageStateError("La victime y est déjà.");
  if (sameSite(victim.bed, site)) {
    throw new TriageStateError(victim.bed?.state === "reserved" ? `Un lit y est déjà réservé (${site.nom}).` : `Le lit est déjà demandé à ${site.nom}.`);
  }
  if (site.free <= 0) throw new TriageStateError(`Plus de lit libre à ${site.nom}.`);
  const bed: BedRequest = {
    kind: site.kind,
    id: site.id,
    nom: site.nom,
    state: site.answers ? "asked" : "reserved",
    at,
    by: actor.username,
    byName: actor.name,
    ...(site.answers ? {} : { answeredAt: at }),
  };
  const history = withEvent(victim.history, signed(site.answers ? "bed_asked" : "bed_reserved", actor, at, { destination: site.nom }));
  const next = withoutBed(victim);
  return replaceVictim(state, index, {
    ...next,
    bed,
    ...(victim.stage === "evacuating" && !site.answers ? { destination: site.nom } : {}),
    updatedAt: at,
    history,
  });
}

/** L'établissement réserve le lit demandé, ou dit pourquoi il ne peut pas recevoir la victime. */
export function answerBed(state: TriageState, id: string, site: SiteRef & { free: number }, answer: BedAnswer, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  if (!victim.bed || !sameSite(victim.bed, site) || victim.bed.state !== "asked") throw new TriageStateError("Cette demande n'attend plus de réponse.");
  if (answer.accept) {
    if (site.free <= 0) throw new TriageStateError(`Plus de lit libre à ${site.nom} : refusez, IRIS propose le suivant.`);
    return replaceVictim(state, index, {
      ...victim,
      bed: { ...victim.bed, state: "reserved", answeredAt: at, answeredByName: actor.name },
      ...(victim.stage === "evacuating" ? { destination: site.nom } : {}),
      updatedAt: at,
      history: withEvent(victim.history, signed("bed_reserved", actor, at, { destination: site.nom })),
    });
  }
  const reason = clean(answer.reason);
  if (!reason) throw new TriageValidationError("Dites pourquoi vous ne pouvez pas la recevoir.");
  if (reason.length > TRIAGE_LIMITS.reasonChars) throw new TriageValidationError(`Motif : ${TRIAGE_LIMITS.reasonChars} caractères au plus.`);
  const refusal: BedRefusal = { kind: site.kind, id: site.id, nom: site.nom, reason, at, byName: actor.name };
  return replaceVictim(state, index, {
    ...withoutBed(victim),
    refusals: [...(victim.refusals ?? []).filter((r) => !sameSite(r, site)), refusal],
    updatedAt: at,
    history: withEvent(victim.history, signed("bed_refused", actor, at, { destination: site.nom, reason })),
  });
}

/** Retire la demande, ou rend le lit réservé, avant le départ. */
export function cancelBed(state: TriageState, id: string, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  if (!victim.bed) throw new TriageStateError("Aucun lit n'est demandé pour cette victime.");
  if (victim.stage === "evacuating") throw new TriageStateError("La victime est en route : ramenez-la, ou demandez un lit ailleurs.");
  return replaceVictim(state, index, {
    ...withoutBed(victim),
    updatedAt: at,
    history: withEvent(victim.history, signed("bed_cancelled", actor, at, { destination: victim.bed.nom })),
  });
}

/** Fait avancer (ou revenir) une victime dans son parcours. `entry` : l'hôpital de campagne dont son point trie les arrivées. */
export function moveVictim(state: TriageState, id: string, asked: unknown, entry: AskedSite | undefined, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  if (!TRIAGE_MOVES.includes(asked as TriageMove)) throw new TriageValidationError(`Geste attendu : ${TRIAGE_MOVES.join(", ")}.`);
  const move = asked as TriageMove;
  if (!movesOf(victim, entry !== undefined).includes(move)) {
    if (victim.color === "black") throw new TriageStateError("Un mort ne s'évacue pas : confiez le corps à une morgue.");
    if (move === "depart" && mayLeave(victim)) {
      throw new TriageStateError(victim.bed ? `${victim.bed.nom} n'a pas encore réservé le lit.` : "Personne ne part sans lit : demandez-en un d'abord.");
    }
    throw new TriageStateError("La victime n'en est pas là de son parcours.");
  }
  const { bed, admitted, ...rest } = victim;
  const here: SiteRef | undefined = bed && { kind: bed.kind, id: bed.id, nom: bed.nom };
  const put = (stage: TriageStage, destination: string, patch: Partial<TriageVictim>) =>
    replaceVictim(state, index, {
      ...rest,
      ...patch,
      stage,
      destination,
      updatedAt: at,
      history: withEvent(victim.history, signed("moved", actor, at, { stage, ...(destination ? { destination } : {}) })),
    });
  if (move === "depart") return put("evacuating", bed!.nom, { bed, ...(admitted ? { admitted } : {}) });
  if (move === "arrive") return put("hospital", here?.nom ?? victim.destination, here ? { admitted: here } : {});
  if (move === "release") return put("released", "", {});
  if (move === "admit") {
    if (entry!.free <= 0) throw new TriageStateError(`Plus de lit libre à ${entry!.nom}.`);
    return put("hospital", entry!.nom, { admitted: { kind: entry!.kind, id: entry!.id, nom: entry!.nom } });
  }
  // Retour : au point de tri, ou à l'hôpital de campagne d'où elle était partie.
  return admitted ? put("hospital", admitted.nom, { admitted }) : put("site", "", {});
}

/**
 * Le corps peut partir vers une morgue : décès constaté à un point de tri, ou
 * survenu dans l'établissement qui soigne la victime. En route, on ne sait pas
 * encore où elle est morte : elle arrive, ou elle revient, d'abord.
 */
export const mayEntrust = (v: Pick<TriageVictim, "color" | "stage">) => v.stage === "hospital" || (v.stage === "site" && v.color === "black");

/** La victime est morte et son corps est confié à une morgue : son lit se libère, sa fiche se ferme. */
export function entrustVictim(state: TriageState, id: string, body: EntrustedBody, actor: TriageActor, at: string): TriageState {
  const index = victimIndex(state, id);
  const victim = state.victims[index];
  if (!mayEntrust(victim)) throw new TriageStateError(NOT_ENTRUSTED[victim.stage] ?? "Constatez d'abord le décès : passez la fiche en catégorie noire.");
  const { bed, ...rest } = victim;
  let history = victim.history;
  if (victim.color !== "black") history = withEvent(history, signed("retriaged", actor, at, { color: "black" }));
  if (bed) history = withEvent(history, signed("bed_cancelled", actor, at, { destination: bed.nom }));
  history = withEvent(history, signed("moved", actor, at, { stage: "morgue", destination: body.nom }));
  return replaceVictim(state, index, { ...rest, color: "black", stage: "morgue", destination: body.nom, body, updatedAt: at, history });
}

const NOT_ENTRUSTED: Partial<Record<TriageStage, string>> = {
  evacuating: "La victime est en route : confirmez son arrivée, ou ramenez-la d'abord.",
  released: "La victime a été laissée libre.",
  morgue: "Le corps est déjà confié à une morgue.",
};

const siteKey = (s: Pick<SiteRef, "kind" | "id">) => `${s.kind}:${s.id}`;

/** Les lits réservés, par établissement (`kind:id`) : ceux des victimes qui ne sont pas encore arrivées. */
export function reservedBeds(state: TriageState): Map<string, number> {
  const out = new Map<string, number>();
  for (const { bed } of state.victims) {
    if (bed?.state === "reserved") out.set(siteKey(bed), (out.get(siteKey(bed)) ?? 0) + 1);
  }
  return out;
}

/** Les lits occupés par des victimes suivies ici : admises et pas reparties. */
export function occupiedBeds(state: TriageState): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of state.victims) {
    if (v.stage === "hospital" && v.admitted) out.set(siteKey(v.admitted), (out.get(siteKey(v.admitted)) ?? 0) + 1);
  }
  return out;
}

/** Ce que le tri a compté pour une opération, les militaires à part (les civils ne lisent pas leurs pertes). */
export interface TriageCount {
  civil: { dead: number; wounded: number };
  military: { dead: number; wounded: number };
}

/** Morts et blessés passés par le tri, par opération. Un blessé soigné ou laissé libre en reste un. */
export function triageCounts(state: TriageState, incidentOf: (pointId: string) => string | undefined): Map<string, TriageCount> {
  const out = new Map<string, TriageCount>();
  for (const v of state.victims) {
    const incidentId = incidentOf(v.pointId);
    if (!incidentId) continue;
    const count = out.get(incidentId) ?? { civil: { dead: 0, wounded: 0 }, military: { dead: 0, wounded: 0 } };
    count[v.military ? "military" : "civil"][v.color === "black" || v.body ? "dead" : "wounded"] += 1;
    out.set(incidentId, count);
  }
  return out;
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
      ...(str(p.incidentId) ? { incidentId: p.incidentId } : {}),
      ...(str(p.fieldHospitalId) ? { fieldHospitalId: p.fieldHospitalId } : {}),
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
      ...(str(e.destination) ? { destination: e.destination } : {}),
      ...(str(e.reason) ? { reason: e.reason } : {}),
    };
  };
  const site = (v: unknown): SiteRef | null => {
    const x = (v ?? {}) as Partial<SiteRef>;
    return BED_SITE_KINDS.includes(x.kind as BedSiteKind) && str(x.id) && str(x.nom) ? { kind: x.kind as BedSiteKind, id: str(x.id), nom: str(x.nom) } : null;
  };
  const bed = (v: unknown): BedRequest | null => {
    const at = site(v);
    const x = (v ?? {}) as Partial<BedRequest>;
    if (!at || (x.state !== "asked" && x.state !== "reserved") || typeof x.at !== "string") return null;
    return {
      ...at,
      state: x.state,
      at: x.at,
      by: str(x.by),
      byName: str(x.byName),
      ...(str(x.answeredAt) ? { answeredAt: x.answeredAt } : {}),
      ...(str(x.answeredByName) ? { answeredByName: x.answeredByName } : {}),
    };
  };
  const refusal = (v: unknown): BedRefusal | null => {
    const at = site(v);
    const x = (v ?? {}) as Partial<BedRefusal>;
    return at && typeof x.at === "string" ? { ...at, reason: str(x.reason), at: x.at, byName: str(x.byName) } : null;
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
    const lit = x.stage === "released" || x.stage === "morgue" || (x.stage === "hospital" && x.admitted?.kind !== "field_hospital") ? null : bed(x.bed);
    const admise = x.stage === "hospital" || x.stage === "evacuating" || x.stage === "morgue" ? site(x.admitted) : null;
    const corps = x.stage === "morgue" && str(x.body?.id) && str(x.body?.nom) ? { id: str(x.body?.id), nom: str(x.body?.nom), recordId: str(x.body?.recordId) } : null;
    const refus = (Array.isArray(x.refusals) ? x.refusals : []).map(refusal).filter((r): r is BedRefusal => r !== null);
    victims.push({
      id: x.id,
      tag: str(x.tag),
      color: x.color as TriageColor,
      pointId: x.pointId as string,
      stage: x.stage as TriageStage,
      destination: x.stage === "site" || x.stage === "released" ? "" : str(x.destination),
      note: str(x.note),
      ...(x.military === true ? { military: true } : {}),
      ...(str(x.specialty) ? { specialty: x.specialty } : {}),
      ...(lit ? { bed: lit } : {}),
      ...(refus.length > 0 ? { refusals: refus } : {}),
      ...(admise ? { admitted: admise } : {}),
      ...(corps ? { body: corps } : {}),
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
