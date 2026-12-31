// ============================================================================
// IRIS — le circuit d'un communiqué de presse (réponse 80, ADR 0055)
//
// « La Cellule communication rédige, le PC FAR vérifie ce qui touche aux
// militaires, le Wali approuve. »
//
//   brouillon → (vérification) → approbation → approuvé → diffusé
//
// Chacun peut renvoyer le texte à la Cellule communication, avec un motif. Un
// texte envoyé ne se modifie plus : la Cellule le reprend d'abord, et il refait
// tout le chemin. Diffusé, il est figé ; une erreur se corrige par un
// rectificatif, qui est un nouveau communiqué.
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

export const RELEASE_STAGES = ["draft", "check", "approval", "approved", "out", "dropped"] as const;
export type ReleaseStage = (typeof RELEASE_STAGES)[number];

export const RELEASE_STEPS = ["sent", "checked", "approved", "returned", "recalled", "out", "dropped"] as const;
export type ReleaseStepName = (typeof RELEASE_STEPS)[number];

/** Par où un communiqué est sorti. IRIS ne l'envoie pas lui-même : la Cellule communication le dit. */
export const RELEASE_OUTLETS = ["agency", "broadcast", "online", "local"] as const;
export type ReleaseOutlet = (typeof RELEASE_OUTLETS)[number];

/** Pourquoi le texte passe par les militaires : il en parle, ou la Cellule communication l'a demandé. */
export type ReleaseCheckReason = "military" | "asked";

export const RELEASE_LIMITS = { title: 160, text: 4000, note: 500, items: 2000 } as const;

export interface ReleaseStep {
  step: ReleaseStepName;
  by: string;
  byName: string;
  byRole: string;
  /** ISO 8601. */
  at: string;
  /** Le motif d'un renvoi ou d'un abandon. */
  note?: string;
}

export interface Release {
  id: string;
  number: number;
  incidentId: string;
  title: string;
  text: string;
  stage: ReleaseStage;
  /** Augmente à chaque modification : on approuve le texte qu'on a lu, pas le suivant. */
  version: number;
  /** La Cellule communication veut que les militaires lisent, même si IRIS n'y trouve rien. */
  askCheck: boolean;
  /** Pourquoi ce texte passe, ou est passé, par les militaires ; absent, il va droit au Wali. */
  checkFor?: ReleaseCheckReason;
  /** Le communiqué diffusé que celui-ci rectifie. */
  corrects?: string;
  outlets?: ReleaseOutlet[];
  by: string;
  byName: string;
  byRole: string;
  at: string;
  editedAt: string;
  steps: ReleaseStep[];
  seeded?: boolean;
}

export interface ReleasesState {
  items: Release[];
  seq: number;
}

export interface ReleaseActor {
  by: string;
  byName: string;
  byRole: string;
}

export interface ReleaseInput {
  incidentId: string;
  title: string;
  text: string;
  askCheck?: boolean;
  corrects?: string;
}

export class ReleaseValidationError extends Error {}
/** Le communiqué n'en est plus là : quelqu'un l'a fait avancer, repris ou modifié entre-temps. */
export class ReleaseConflictError extends Error {}
export class ReleaseNotFoundError extends Error {}

const clean = (value: string | undefined, max: number): string => (value ?? "").trim().slice(0, max);

export function emptyReleasesState(): ReleasesState {
  return { items: [], seq: 0 };
}

export function findRelease(state: ReleasesState, id: string): Release {
  const r = state.items.find((x) => x.id === id);
  if (!r) throw new ReleaseNotFoundError(`Communiqué ${id} introuvable.`);
  return r;
}

const put = (state: ReleasesState, r: Release): ReleasesState => ({ ...state, items: state.items.map((x) => (x.id === r.id ? r : x)) });

function words(input: { title: string; text: string }): { title: string; text: string } {
  const title = clean(input.title, RELEASE_LIMITS.title);
  const text = clean(input.text, RELEASE_LIMITS.text);
  if (!title) throw new ReleaseValidationError("Donnez un titre au communiqué.");
  if (!text) throw new ReleaseValidationError("Écrivez le texte du communiqué.");
  return { title, text };
}

export function draftRelease(state: ReleasesState, input: ReleaseInput, author: ReleaseActor, now: string): { state: ReleasesState; release: Release } {
  const { title, text } = words(input);
  if (input.corrects) {
    const wrong = findRelease(state, input.corrects);
    if (wrong.stage !== "out" || wrong.incidentId !== input.incidentId) throw new ReleaseValidationError("Un rectificatif corrige un communiqué diffusé, sur la même opération.");
  }
  const number = state.seq + 1;
  const release: Release = {
    id: `CP-${String(number).padStart(4, "0")}`,
    number,
    incidentId: input.incidentId,
    title,
    text,
    stage: "draft",
    version: 1,
    askCheck: input.askCheck ?? false,
    ...(input.corrects ? { corrects: input.corrects } : {}),
    ...author,
    at: now,
    editedAt: now,
    steps: [],
  };
  return { state: { items: [release, ...state.items].slice(0, RELEASE_LIMITS.items), seq: number }, release };
}

function at(state: ReleasesState, id: string, stages: readonly ReleaseStage[], otherwise: string): Release {
  const r = findRelease(state, id);
  if (!stages.includes(r.stage)) throw new ReleaseConflictError(otherwise);
  return r;
}

export function editRelease(state: ReleasesState, id: string, input: Pick<ReleaseInput, "title" | "text" | "askCheck">, now: string): ReleasesState {
  const r = at(state, id, ["draft"], "Ce communiqué est parti : reprenez-le avant de le modifier.");
  return put(state, { ...r, ...words(input), askCheck: input.askCheck ?? r.askCheck, version: r.version + 1, editedAt: now });
}

const stamp = (r: Release, step: ReleaseStepName, actor: ReleaseActor, now: string, note?: string): ReleaseStep[] => [
  ...r.steps,
  { step, ...actor, at: now, ...(note ? { note } : {}) },
];

/** La Cellule communication envoie : aux militaires si le texte en parle ou si elle le demande, sinon au Wali. */
export function sendRelease(state: ReleasesState, id: string, touchesMilitary: boolean, actor: ReleaseActor, now: string): ReleasesState {
  const { checkFor: _before, ...r } = at(state, id, ["draft"], "Ce communiqué est déjà parti.");
  const checkFor: ReleaseCheckReason | undefined = touchesMilitary ? "military" : r.askCheck ? "asked" : undefined;
  return put(state, { ...r, stage: checkFor ? "check" : "approval", ...(checkFor ? { checkFor } : {}), steps: stamp(r, "sent", actor, now) });
}

const CHANGED = "Le texte a changé depuis que vous l'avez ouvert : relisez-le.";

export function checkRelease(state: ReleasesState, id: string, version: number, actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["check"], "Ce communiqué n'est plus à vérifier.");
  if (r.version !== version) throw new ReleaseConflictError(CHANGED);
  return put(state, { ...r, stage: "approval", steps: stamp(r, "checked", actor, now) });
}

export function approveRelease(state: ReleasesState, id: string, version: number, actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["approval"], "Ce communiqué n'attend plus d'approbation.");
  if (r.version !== version) throw new ReleaseConflictError(CHANGED);
  return put(state, { ...r, stage: "approved", steps: stamp(r, "approved", actor, now) });
}

/** Renvoyé à la Cellule communication, avec ce qu'il faut changer ; on se ravise tant que rien n'est diffusé. */
export function returnRelease(state: ReleasesState, id: string, note: string, actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["check", "approval", "approved"], "Ce communiqué ne peut plus être renvoyé.");
  const why = clean(note, RELEASE_LIMITS.note);
  if (!why) throw new ReleaseValidationError("Dites ce qu'il faut changer.");
  return put(state, { ...r, stage: "draft", steps: stamp(r, "returned", actor, now, why) });
}

/** La Cellule communication reprend son texte ; ce qui était vérifié ou approuvé est à refaire. */
export function recallRelease(state: ReleasesState, id: string, actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["check", "approval", "approved"], "Ce communiqué ne peut plus être repris.");
  return put(state, { ...r, stage: "draft", steps: stamp(r, "recalled", actor, now) });
}

export function issueRelease(state: ReleasesState, id: string, outlets: readonly string[], actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["approved"], "Seul un communiqué approuvé par le Wali se diffuse.");
  const by = RELEASE_OUTLETS.filter((o) => outlets.includes(o));
  if (by.length === 0) throw new ReleaseValidationError("Dites par où le communiqué est sorti.");
  return put(state, { ...r, stage: "out", outlets: by, steps: stamp(r, "out", actor, now) });
}

export function dropRelease(state: ReleasesState, id: string, note: string | undefined, actor: ReleaseActor, now: string): ReleasesState {
  const r = at(state, id, ["draft"], "Reprenez ce communiqué avant de l'abandonner.");
  return put(state, { ...r, stage: "dropped", steps: stamp(r, "dropped", actor, now, clean(note, RELEASE_LIMITS.note)) });
}

/** Le motif du dernier renvoi, tant que le texte n'est pas reparti. */
export function pendingReturn(r: Release): ReleaseStep | undefined {
  const last = r.steps.at(-1);
  return r.stage === "draft" && last?.step === "returned" ? last : undefined;
}

/**
 * Les mots qui disent qu'un texte parle des militaires, en français, en anglais
 * et en arabe. Les NOMS des unités et des établissements sont cherchés à part,
 * dans les registres. Mieux vaut une lecture de trop qu'une de moins : le PC FAR
 * laisse passer d'un geste ce qui ne le concerne pas.
 */
const MILITARY_WORDS = [
  /(?<![\p{L}\p{N}])FAR(?![\p{L}\p{N}])/u,
  /(?<![\p{L}\p{N}])(militaires?|military|armees?|army|armed forces|soldats?|soldiers?|troupes?|troops|bataillons?|battalions?|regiments?|gendarmes?|gendarmerie|parachutistes?|helicopteres?|helicopters?|hmc)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])genie(?! civil)(?![\p{L}\p{N}])/iu,
  /عسكري|القوات المسلحة|الجيش|جنود|جندي|الدرك/u,
];

export function speaksOfMilitary(text: string): boolean {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "");
  return MILITARY_WORDS.some((w) => w.test(plain));
}

/** Relit un état enregistré ; ce qui n'a pas la forme d'un communiqué est laissé de côté. */
export function restoreReleasesState(raw: unknown): ReleasesState {
  const r = raw as Partial<ReleasesState> | null;
  const items = (Array.isArray(r?.items) ? r.items : [])
    .filter((x): x is Release => !!x && typeof x.id === "string" && typeof x.incidentId === "string" && typeof x.title === "string" && typeof x.text === "string" && RELEASE_STAGES.includes(x.stage))
    .map((x) => ({ ...x, version: x.version || 1, askCheck: x.askCheck ?? false, steps: Array.isArray(x.steps) ? x.steps : [] }));
  const top = Math.max(0, ...items.map((x) => x.number || 0));
  return { items, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
