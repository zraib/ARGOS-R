// ============================================================================
// IRIS — le relevé des dommages : une fiche par bâtiment ou ouvrage évalué
//
// Règles pures, sans NestJS ni stockage. Ce sont les agents sur le terrain
// (le rôle `resp_unit`, que l'ancien rôle `field_agent` rejoint) qui relèvent
// les dommages ; le commandement les lit (décision du 15 décembre 2026,
// ADR 0019).
//
// Une fiche est un lieu de l'opération : elle a un point sur la carte et une
// nature (ADR 0092). Elle porte l'évaluation EN VIGUEUR (grade EMS-98, état,
// personnes à reloger, note, qui et quand) et l'HISTORIQUE des évaluations précédentes. Réévaluer ne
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

/** Ce qui est touché : une habitation, un établissement qui reçoit du public, un lieu de soins, une route ou un pont, un réseau. */
export const DAMAGE_KINDS = ["housing", "public", "health", "road", "network", "other"] as const;
export type DamageKind = (typeof DAMAGE_KINDS)[number];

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
  /** Personnes qui y vivaient et qu'il faut loger ailleurs, à l'heure du constat. */
  displaced: number;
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
  /** L'opération ; une fiche ouverte avant l'ADR 0092 peut n'en avoir aucune. */
  incidentId?: string;
  kind: DamageKind;
  /** Le point [longitude, latitude] ; absent des fiches d'avant l'ADR 0092 tant qu'on ne l'a pas posé. */
  ll?: [number, number];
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
export interface NewAssessmentInput extends ReassessmentInput, Site {}

/** Ce qu'est la fiche, et où : ce qu'une réévaluation ne change pas. */
export interface Site {
  incidentId: string;
  kind: string;
  building: string;
  zone: string;
  ll: readonly number[];
}

/** Ce qu'un évaluateur saisit pour réévaluer. */
export interface ReassessmentInput {
  grade: number;
  habitability: string;
  displaced?: number;
  note?: string;
}

export const DAMAGE_LIMITS = {
  buildingChars: 120,
  zoneChars: 120,
  noteChars: 500,
  displaced: 10_000,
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

/** Rien à reloger là où l'on peut rester. */
function displacedOf(input: unknown, habitability: Habitability): number {
  if (input === undefined || input === null || habitability === "ok") return 0;
  const n = Number(input);
  if (!Number.isInteger(n) || n < 0 || n > DAMAGE_LIMITS.displaced) throw new DamageValidationError(`Personnes à reloger : de 0 à ${DAMAGE_LIMITS.displaced}.`);
  return n;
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
function evaluationOf(input: ReassessmentInput, actor: DamageActor, at: string): DamageEvaluation {
  const grade = gradeOf(input.grade);
  const habitability = habitabilityOf(input.habitability);
  consistent(grade, habitability);
  return { grade, habitability, displaced: displacedOf(input.displaced, habitability), note: noteOf(input.note), at, assessor: actor.username, assessorName: actor.name };
}

/** Ce qu'est la fiche, et où. */
function siteOf(input: Site): Pick<DamageAssessment, "incidentId" | "kind" | "building" | "zone" | "ll"> {
  const incidentId = clean(input.incidentId);
  if (!incidentId) throw new DamageValidationError("Choisissez l'opération de cette évaluation.");
  if (!DAMAGE_KINDS.includes(input.kind as DamageKind)) throw new DamageValidationError("Dites ce qui est touché.");
  const building = clean(input.building);
  const zone = clean(input.zone);
  if (!building) throw new DamageValidationError("Le type de bâtiment est requis.");
  if (!zone) throw new DamageValidationError("Le lieu est requis.");
  if (building.length > DAMAGE_LIMITS.buildingChars || zone.length > DAMAGE_LIMITS.zoneChars) {
    throw new DamageValidationError(`${DAMAGE_LIMITS.buildingChars} caractères au plus par champ.`);
  }
  const ll = pointOf(input.ll);
  if (!ll) throw new DamageValidationError("Posez le point sur la carte.");
  return { incidentId, kind: input.kind as DamageKind, building, zone, ll };
}

function pointOf(v: unknown): [number, number] | undefined {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const [lng, lat] = v as unknown[];
  if (typeof lng !== "number" || typeof lat !== "number" || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return undefined;
  return [lng, lat];
}

const at = (state: DamageState, id: string): DamageAssessment => {
  const d = state.items.find((x) => x.id === id);
  if (!d) throw new DamageNotFoundError(`Fiche ${id} introuvable.`);
  return d;
};

const replace = (state: DamageState, d: DamageAssessment): DamageState => ({ ...state, items: state.items.map((x) => (x.id === d.id ? d : x)) });

/** Ouvre une fiche pour un bâtiment. */
export function openAssessment(state: DamageState, input: NewAssessmentInput, actor: DamageActor, now: string, id: string): DamageState {
  const site = siteOf(input);
  const evaluation = evaluationOf(input, actor, now);
  if (state.items.length >= DAMAGE_LIMITS.items) throw new DamageStateError(`Le registre tient ${DAMAGE_LIMITS.items} fiches au plus.`);
  return { ...state, items: [...state.items, { id, ...site, ...evaluation, history: [] }] };
}

/** Réévalue une fiche : l'évaluation en vigueur passe dans l'historique. */
export function reassess(state: DamageState, id: string, input: ReassessmentInput, actor: DamageActor, now: string): DamageState {
  const current = at(state, id);
  const { grade, habitability, displaced, note, at: when, assessor, assessorName } = current;
  const history = [...current.history, { grade, habitability, displaced, note, at: when, assessor, assessorName }].slice(-DAMAGE_LIMITS.history);
  return replace(state, { ...current, ...evaluationOf(input, actor, now), history });
}

/** Corrige ce qu'est la fiche ou son point, sans toucher au constat ; ce qui n'est pas donné reste. */
export function relocate(state: DamageState, id: string, input: Partial<Site>): DamageState {
  const current = at(state, id);
  const { incidentId = "", kind, building, zone, ll = [] } = current;
  const { seeded: _seeded, ...rest } = current;
  return replace(state, { ...rest, ...siteOf({ incidentId, kind, building, zone, ll, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) }) });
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
      displaced: Number.isInteger(e.displaced) && Number(e.displaced) >= 0 ? Number(e.displaced) : 0,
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
    const ll = pointOf(d.ll);
    items.push({
      id: d.id,
      ...(str(d.incidentId) ? { incidentId: str(d.incidentId) } : {}),
      kind: DAMAGE_KINDS.includes(d.kind as DamageKind) ? (d.kind as DamageKind) : "other",
      ...(ll ? { ll } : {}),
      building: str(d.building),
      zone: str(d.zone),
      ...now,
      history,
      ...(d.seeded === true ? { seeded: true } : {}),
    });
  }
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const used = items.map((d) => Number(/^EV-(\d+)$/.exec(d.id)?.[1] ?? 0));
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { items, seq: Math.max(saved, ...used) };
}
