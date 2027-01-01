// ============================================================================
// IRIS — les croquis de la carte (domaine pur, ADR 0088)
//
// Un croquis dit ce qu'on pense sur la carte : un axe, un secteur, un point à
// retenir, un mot. Il n'engage personne : ce qui interdit, filtre ou ouvre un
// passage est un tracé de la conduite (`tracings`, ADR 0057).
//
// Son auteur choisit qui le lit : lui seul, son côté, ou tous. Rattaché à une
// opération, il n'est lu que par ceux qui la voient, et s'efface de la carte
// quand elle se clôt.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

/** Un point, un trait, une flèche, une zone, un cercle, un texte posé. */
export const SKETCH_KINDS = ["point", "line", "arrow", "zone", "circle", "text"] as const;
export type SketchKind = (typeof SKETCH_KINDS)[number];

/** Le nom de la couleur ; l'écran choisit la teinte. */
export const SKETCH_COLORS = ["blue", "red", "orange", "green", "violet", "black"] as const;
export type SketchColor = (typeof SKETCH_COLORS)[number];

/** Qui lit le croquis : son auteur, son côté (militaire ou civil), ou tous. */
export const SKETCH_AUDIENCES = ["me", "side", "all"] as const;
export type SketchAudience = (typeof SKETCH_AUDIENCES)[number];

export type SketchSide = "military" | "civil";

/** Longitude, latitude. */
export type LngLat = [number, number];

export interface SketchActor {
  by: string;
  byName: string;
  byRole: string;
}

export interface Sketch extends SketchActor {
  /** `CRQ-n`. */
  id: string;
  kind: SketchKind;
  /** Le nom écrit à côté ; le texte lui-même pour un texte posé. */
  label: string;
  note?: string;
  color: SketchColor;
  /** Le point, le centre du cercle, le trait ou le contour. */
  points: LngLat[];
  /** Le rayon d'un cercle, en mètres. */
  radiusM?: number;
  /** L'opération qu'il concerne. */
  incidentId?: string;
  audience: SketchAudience;
  /** Le côté de son auteur. */
  side: SketchSide;
  at: string;
  /** Qui l'a changé en dernier, et quand. */
  edited?: SketchActor & { at: string };
  seeded?: boolean;
}

export interface SketchesState {
  items: Sketch[];
  nextNumber: number;
}

export interface SketchInput {
  kind: SketchKind;
  label?: string;
  note?: string;
  color: SketchColor;
  points: LngLat[];
  radiusM?: number;
  incidentId?: string;
  audience: SketchAudience;
}

/** Ce qui se change après coup. Un texte vide efface le nom, la remarque ou l'opération. */
export type SketchEdit = Partial<Omit<SketchInput, "kind">>;

export const SKETCH_LIMITS = {
  label: 80,
  note: 300,
  /** Un trait à main levée, allégé par l'écran avant l'envoi. */
  points: 400,
  radiusMin: 20,
  radiusMax: 200_000,
  /** Croquis gardés par compte, puis pour toute la station. */
  perAccount: 200,
  items: 4000,
} as const;

export class SketchValidationError extends Error {}
export class SketchNotFoundError extends Error {}

export function emptySketchesState(): SketchesState {
  return { items: [], nextNumber: 1 };
}

export function findSketch(state: SketchesState, id: string): Sketch {
  const s = state.items.find((x) => x.id === id);
  if (!s) throw new SketchNotFoundError(`Croquis introuvable : ${id}`);
  return s;
}

export const sameAccount = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function addSketch(state: SketchesState, input: SketchInput, side: SketchSide, actor: SketchActor, at: string): { state: SketchesState; sketch: Sketch } {
  if (state.items.filter((s) => sameAccount(s.by, actor.by)).length >= SKETCH_LIMITS.perAccount) {
    throw new SketchValidationError(`Vous avez déjà ${SKETCH_LIMITS.perAccount} croquis : effacez-en avant d'en dessiner d'autres.`);
  }
  const sketch: Sketch = {
    id: `CRQ-${state.nextNumber}`,
    kind: input.kind,
    label: labelOf(input.kind, input.label),
    ...optional("note", text(input.note, "La remarque", SKETCH_LIMITS.note)),
    color: input.color,
    ...shapeOf(input.kind, input.points, input.radiusM),
    ...optional("incidentId", text(input.incidentId, "L'opération", 40)),
    audience: input.audience,
    side,
    ...actor,
    at,
  };
  const items = [...state.items, sketch];
  return { state: { items: items.slice(Math.max(0, items.length - SKETCH_LIMITS.items)), nextNumber: state.nextNumber + 1 }, sketch };
}

export function editSketch(state: SketchesState, id: string, edit: SketchEdit, actor: SketchActor, at: string): { state: SketchesState; sketch: Sketch } {
  const was = findSketch(state, id);
  const { note: oldNote, incidentId: oldIncident, radiusM: oldRadius, points: oldPoints, ...rest } = was;
  const shape = edit.points || edit.radiusM !== undefined ? shapeOf(was.kind, edit.points ?? oldPoints, edit.radiusM ?? oldRadius) : { points: oldPoints, ...optional("radiusM", oldRadius) };
  const sketch: Sketch = {
    ...rest,
    label: edit.label === undefined ? was.label : labelOf(was.kind, edit.label),
    ...optional("note", edit.note === undefined ? oldNote : text(edit.note, "La remarque", SKETCH_LIMITS.note)),
    color: edit.color ?? was.color,
    ...shape,
    ...optional("incidentId", edit.incidentId === undefined ? oldIncident : text(edit.incidentId, "L'opération", 40)),
    audience: edit.audience ?? was.audience,
    edited: { ...actor, at },
  };
  return { state: { ...state, items: state.items.map((s) => (s.id === id ? sketch : s)) }, sketch };
}

export function eraseSketch(state: SketchesState, id: string): SketchesState {
  findSketch(state, id);
  return { ...state, items: state.items.filter((s) => s.id !== id) };
}

// ---------------------------------------------------------------------------
// Contrôles
// ---------------------------------------------------------------------------

/** Au décimètre : au-delà, un clic ne veut plus rien dire. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

const optional = <K extends string, V>(key: K, value: V | undefined): { [k in K]?: V } => (value === undefined || value === "" ? {} : ({ [key]: value } as { [k in K]?: V }));

function text(raw: string | undefined, label: string, max: number): string {
  const v = (raw ?? "").trim();
  if (v.length > max) throw new SketchValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function labelOf(kind: SketchKind, raw: string | undefined): string {
  const v = text(raw, "Le nom", SKETCH_LIMITS.label);
  if (!v && kind === "text") throw new SketchValidationError("Écrivez le texte à poser sur la carte.");
  return v;
}

const FEWEST: Record<SketchKind, number> = { point: 1, circle: 1, text: 1, line: 2, arrow: 2, zone: 3 };

/** La forme, vérifiée selon la sorte du croquis. */
function shapeOf(kind: SketchKind, raw: readonly LngLat[], radiusM: number | undefined): Pick<Sketch, "points" | "radiusM"> {
  const points: LngLat[] = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every((x) => typeof x === "number" && Number.isFinite(x)) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) {
      throw new SketchValidationError("Une position se donne en longitude et latitude.");
    }
    const q: LngLat = [round(p[0]), round(p[1])];
    const last = points.at(-1);
    if (!last || last[0] !== q[0] || last[1] !== q[1]) points.push(q);
  }
  // Un contour rendu fermé porte deux fois son premier sommet.
  if (kind === "zone" && points.length > 3 && points[0][0] === points.at(-1)![0] && points[0][1] === points.at(-1)![1]) points.pop();
  const single = FEWEST[kind] === 1;
  if (points.length < FEWEST[kind] || (single && points.length > 1)) {
    throw new SketchValidationError(single ? "Ce croquis tient en un point." : kind === "zone" ? "Une zone a au moins trois sommets." : "Un trait a un début et une fin.");
  }
  if (points.length > SKETCH_LIMITS.points) throw new SketchValidationError(`Un croquis a ${SKETCH_LIMITS.points} points au plus.`);
  if (kind !== "circle") {
    if (radiusM !== undefined) throw new SketchValidationError("Un rayon ne va qu'avec un cercle.");
    return { points };
  }
  if (radiusM === undefined || !Number.isInteger(radiusM) || radiusM < SKETCH_LIMITS.radiusMin || radiusM > SKETCH_LIMITS.radiusMax) {
    throw new SketchValidationError(`Le rayon d'un cercle va de ${SKETCH_LIMITS.radiusMin} m à ${SKETCH_LIMITS.radiusMax / 1000} km.`);
  }
  return { points, radiusM };
}

/** Un état relu du stockage : ce qui n'est pas un croquis est laissé de côté. */
export function restoreSketchesState(raw: unknown): SketchesState {
  const r = (raw ?? {}) as Partial<SketchesState>;
  const items = (Array.isArray(r.items) ? r.items : []).filter(
    (s): s is Sketch =>
      !!s && typeof s.id === "string" && typeof s.by === "string" && SKETCH_KINDS.includes(s.kind) && SKETCH_COLORS.includes(s.color) &&
      SKETCH_AUDIENCES.includes(s.audience) && Array.isArray(s.points) && s.points.length > 0,
  );
  const highest = items.reduce((m, s) => Math.max(m, Number(s.id.slice(4)) || 0), 0);
  return { items, nextNumber: Math.max(highest + 1, typeof r.nextNumber === "number" ? r.nextNumber : 1) };
}
