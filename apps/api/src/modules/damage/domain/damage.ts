// ============================================================================
// IRIS — le relevé des dommages : une fiche par bâtiment ou ouvrage évalué
//
// Règles pures, sans NestJS ni stockage. Ce sont les agents sur le terrain
// (le rôle `resp_unit`, que l'ancien rôle `field_agent` rejoint) qui relèvent
// les dommages ; le commandement les lit (décision du 15 décembre 2026,
// ADR 0019).
//
// Une fiche porte l'évaluation EN VIGUEUR (grade EMS-98, habitabilité, note,
// qui et quand) et l'HISTORIQUE des évaluations précédentes. Réévaluer ne
// réécrit pas le passé : l'évaluation en vigueur passe dans l'historique et
// la nouvelle prend sa place. Revenir constater qu'un bâtiment n'a pas bougé
// est une réévaluation comme une autre : elle date le dernier constat.
// ============================================================================

/** Habitabilité constatée : habitable, accès restreint, inhabitable. */
export type Habitability = "ok" | "restricted" | "no";
export const HABITABILITIES: readonly Habitability[] = ["ok", "restricted", "no"];

/** Grade de dommage de l'échelle EMS-98, de 1 (négligeable) à 5 (destruction). */
export type DamageGrade = 1 | 2 | 3 | 4 | 5;
export const GRADES: readonly DamageGrade[] = [1, 2, 3, 4, 5];

/** Qui évalue : le compte de la session, jamais un nom saisi dans la requête. */
export interface DamageActor {
  /** Matricule du compte. */
  username: string;
  /** Nom affiché au moment de l'évaluation (grade et nom). */
  name: string;
}

/** Une évaluation : ce qui a été constaté, par qui, quand. */
export interface DamageEvaluation {
  grade: DamageGrade;
  habitability: Habitability;
  /** Observation libre (fissures, accès, risque d'effondrement…) ; peut être vide. */
  note: string;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  /** Matricule de l'évaluateur. */
  assessor: string;
  /** Nom de l'évaluateur au moment de l'évaluation. */
  assessorName: string;
}

/** Une fiche : le bâtiment, son évaluation en vigueur et les précédentes. */
export interface DamageAssessment extends DamageEvaluation {
  /** « EV-<n> », attribué par le serveur. */
  id: string;
  /** Type de bâtiment ou d'ouvrage (« École primaire », « Pont routier »). */
  building: string;
  /** Lieu : douar, commune, quartier. */
  zone: string;
  /** Évaluations précédentes, de la plus ancienne à la plus récente. */
  history: DamageEvaluation[];
  /** Fiche de démonstration (retirée quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** L'état tenu par le module. */
export interface DamageState {
  /** Fiches, dans l'ordre où elles ont été ouvertes. */
  items: DamageAssessment[];
  /** Compteur des identifiants attribués (jamais réutilisés). */
  seq: number;
}

/** Ce qu'un évaluateur saisit pour ouvrir une fiche. */
export interface NewAssessmentInput {
  building: string;
  zone: string;
  grade: number;
  habitability: string;
  note?: string;
}

/** Ce qu'un évaluateur saisit pour réévaluer. */
export interface ReassessmentInput {
  grade: number;
  habitability: string;
  note?: string;
}

export const DAMAGE_LIMITS = {
  buildingChars: 120,
  zoneChars: 120,
  noteChars: 500,
  /** Évaluations précédentes gardées par fiche ; les plus anciennes sortent au-delà. */
  history: 20,
  /** Fiches au plus dans le registre. */
  items: 5000,
} as const;

export function emptyDamageState(): DamageState {
  return { items: [], seq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class DamageValidationError extends Error {}

/** La fiche visée n'existe pas. */
export class DamageNotFoundError extends Error {}

/** Le geste n'a pas de sens dans l'état présent (registre plein). */
export class DamageStateError extends Error {}

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** Une note garde ses retours à la ligne, sans en empiler plus de deux. */
const cleanNote = (s: unknown) =>
  typeof s === "string" ? s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";

function gradeOf(input: unknown): DamageGrade {
  const g = Number(input);
  if (!GRADES.includes(g as DamageGrade)) throw new DamageValidationError("Le grade va de 1 à 5 (EMS-98).");
  return g as DamageGrade;
}

function habitabilityOf(input: unknown): Habitability {
  if (!HABITABILITIES.includes(input as Habitability)) {
    throw new DamageValidationError("Habitabilité attendue : ok, restricted ou no.");
  }
  return input as Habitability;
}

function noteOf(input: unknown): string {
  const note = cleanNote(input);
  if (note.length > DAMAGE_LIMITS.noteChars) throw new DamageValidationError(`Note : ${DAMAGE_LIMITS.noteChars} caractères au plus.`);
  return note;
}

/**
 * Le constat doit tenir debout : un bâtiment détruit (grade 5) ne peut pas
 * être déclaré habitable ni d'accès restreint.
 */
function consistent(grade: DamageGrade, habitability: Habitability): void {
  if (grade === 5 && habitability !== "no") {
    throw new DamageValidationError("Un bâtiment au grade 5 (destruction) est inhabitable.");
  }
}

/** Valide le constat d'une évaluation (nouvelle fiche ou réévaluation). */
export function evaluationOf(input: ReassessmentInput, actor: DamageActor, at: string): DamageEvaluation {
  const grade = gradeOf(input.grade);
  const habitability = habitabilityOf(input.habitability);
  consistent(grade, habitability);
  return { grade, habitability, note: noteOf(input.note), at, assessor: actor.username, assessorName: actor.name };
}

/** Ouvre une fiche. */
export function openAssessment(
  state: DamageState,
  input: NewAssessmentInput,
  actor: DamageActor,
  at: string,
  id: string,
): DamageState {
  const building = clean(input.building);
  const zone = clean(input.zone);
  if (!building) throw new DamageValidationError("Le type de bâtiment est requis.");
  if (!zone) throw new DamageValidationError("Le lieu est requis.");
  if (building.length > DAMAGE_LIMITS.buildingChars || zone.length > DAMAGE_LIMITS.zoneChars) {
    throw new DamageValidationError(`${DAMAGE_LIMITS.buildingChars} caractères au plus par champ.`);
  }
  const evaluation = evaluationOf(input, actor, at);
  if (state.items.length >= DAMAGE_LIMITS.items) {
    throw new DamageStateError(`Le registre tient ${DAMAGE_LIMITS.items} fiches au plus.`);
  }
  const item: DamageAssessment = { id, building, zone, ...evaluation, history: [] };
  return { ...state, items: [...state.items, item] };
}

/** Réévalue une fiche : l'évaluation en vigueur passe dans l'historique. */
export function reassess(state: DamageState, id: string, input: ReassessmentInput, actor: DamageActor, at: string): DamageState {
  const index = state.items.findIndex((d) => d.id === id);
  if (index < 0) throw new DamageNotFoundError(`Fiche ${id} introuvable.`);
  const evaluation = evaluationOf(input, actor, at);
  const current = state.items[index];
  const previous: DamageEvaluation = {
    grade: current.grade,
    habitability: current.habitability,
    note: current.note,
    at: current.at,
    assessor: current.assessor,
    assessorName: current.assessorName,
  };
  const history = [...current.history, previous].slice(-DAMAGE_LIMITS.history);
  const items = [...state.items];
  items[index] = { ...current, ...evaluation, history };
  return { ...state, items };
}

/** Retire une fiche (saisie en double, erreur de bâtiment). */
export function removeAssessment(state: DamageState, id: string): DamageState {
  if (!state.items.some((d) => d.id === id)) throw new DamageNotFoundError(`Fiche ${id} introuvable.`);
  return { ...state, items: state.items.filter((d) => d.id !== id) };
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restoreDamageState(raw: unknown): DamageState {
  const base = emptyDamageState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<DamageState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const evaluation = (v: unknown): DamageEvaluation | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<DamageEvaluation>;
    if (!GRADES.includes(e.grade as DamageGrade) || !HABITABILITIES.includes(e.habitability as Habitability)) return null;
    if (typeof e.at !== "string") return null;
    return {
      grade: e.grade as DamageGrade,
      habitability: e.habitability as Habitability,
      note: str(e.note),
      at: e.at,
      assessor: str(e.assessor),
      assessorName: str(e.assessorName),
    };
  };
  const items: DamageAssessment[] = [];
  for (const v of Array.isArray(r.items) ? r.items : []) {
    if (!v || typeof v !== "object") continue;
    const d = v as Partial<DamageAssessment>;
    const now = evaluation(d);
    if (typeof d.id !== "string" || !str(d.building) || !str(d.zone) || !now) continue;
    const history = (Array.isArray(d.history) ? d.history : [])
      .map(evaluation)
      .filter((e): e is DamageEvaluation => e !== null)
      .slice(-DAMAGE_LIMITS.history);
    items.push({ id: d.id, building: str(d.building), zone: str(d.zone), ...now, history, ...(d.seeded === true ? { seeded: true } : {}) });
  }
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const used = items.map((d) => Number(/^EV-(\d+)$/.exec(d.id)?.[1] ?? 0));
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { items, seq: Math.max(saved, ...used) };
}
