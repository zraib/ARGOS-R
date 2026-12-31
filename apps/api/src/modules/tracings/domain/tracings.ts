// ============================================================================
// IRIS — ce que la conduite trace sur la carte (domaine pur, ADR 0057)
//
// Trois sortes de tracés, chacun rattaché à une opération :
//   - le périmètre (`perimeter`) : un contour, ou un cercle ;
//   - le barrage (`roadblock`)   : un point, qu'une unité peut tenir ;
//   - l'itinéraire (`route`)     : des points de passage, et la route suivie
//     quand le moteur d'itinéraires l'a donnée.
//
// Un tracé est PRÉVU, puis EN PLACE quand c'est vrai sur le terrain, puis LEVÉ.
// Un tracé prévu s'efface ; un tracé qui a été en place ne s'efface pas, il se
// lève, et l'on garde qui l'a mis et qui l'a levé.
//
// Chacun appartient au PC qui l'a tracé (`desk`) : le PC FAR, le PC tactique ou
// le PC opérationnel. Le service dit qui agit sur lequel.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const TRACING_KINDS = ["perimeter", "roadblock", "route"] as const;
export type TracingKind = (typeof TRACING_KINDS)[number];

/**
 * La consigne qui va avec, selon la sorte :
 *   - `forbidden` personne n'entre, `rescue` les secours seulement, `evacuate`
 *     la population quitte la zone, `closed` personne ne passe,
 *     `evacuation` la sortie de la population, `detour` la déviation des autres.
 */
export const TRACING_RULES = ["forbidden", "rescue", "evacuate", "closed", "evacuation", "detour"] as const;
export type TracingRule = (typeof TRACING_RULES)[number];
export const RULES_OF: Record<TracingKind, readonly TracingRule[]> = {
  perimeter: ["forbidden", "rescue", "evacuate"],
  roadblock: ["closed", "rescue"],
  route: ["rescue", "evacuation", "detour"],
};

export const TRACING_STATES = ["planned", "active", "lifted"] as const;
export type TracingState = (typeof TRACING_STATES)[number];

/** Le PC à qui le tracé appartient. */
export const TRACING_DESKS = ["far", "pct", "pco"] as const;
export type TracingDesk = (typeof TRACING_DESKS)[number];

/** `moved` : le tracé a changé de place alors qu'il était en place. */
export const TRACING_STEPS = ["drawn", "active", "moved", "lifted"] as const;
export type TracingStepKind = (typeof TRACING_STEPS)[number];

/** Longitude, latitude. */
export type LngLat = [number, number];

export interface TracingActor {
  by: string;
  byName: string;
  byRole: string;
}

export interface TracingStep extends TracingActor {
  step: TracingStepKind;
  at: string;
  /** Pourquoi le tracé est levé, si on l'a dit. */
  note?: string;
}

export interface Tracing {
  /** `TRC-n`. */
  id: string;
  incidentId: string;
  kind: TracingKind;
  rule: TracingRule;
  name: string;
  /** Le contour, le centre du cercle, le barrage, ou les points de passage. */
  points: LngLat[];
  /** Le rayon d'un périmètre tracé en cercle, en mètres. */
  radiusM?: number;
  /** La route suivie entre les points de passage, quand elle est connue. */
  line?: LngLat[];
  state: TracingState;
  desk: TracingDesk;
  /** L'unité qui tient le barrage ou le périmètre. */
  unitId?: string;
  note?: string;
  /** Du plus ancien au plus récent. */
  steps: TracingStep[];
  seeded?: boolean;
}

export interface TracingsState {
  items: Tracing[];
  nextNumber: number;
}

export interface TracingInput {
  incidentId: string;
  kind: TracingKind;
  rule: TracingRule;
  name: string;
  points: LngLat[];
  radiusM?: number;
  line?: LngLat[];
  unitId?: string;
  note?: string;
}

/** Ce qui se change après coup. Un texte vide efface la remarque ou l'unité. */
export type TracingEdit = Partial<Pick<TracingInput, "rule" | "name" | "points" | "radiusM" | "line" | "unitId" | "note">>;

export const TRACING_LIMITS = {
  name: 80,
  note: 300,
  /** Sommets d'un contour. */
  outline: 100,
  /** Points de passage d'un itinéraire. */
  stops: 25,
  /** Points de la route suivie. */
  line: 4000,
  radiusMin: 20,
  radiusMax: 50_000,
  /** Tracés gardés pour toute la station ; les plus anciens levés sortent au-delà. */
  items: 5000,
} as const;

export class TracingValidationError extends Error {}
export class TracingNotFoundError extends Error {}
export class TracingConflictError extends Error {}

export function emptyTracingsState(): TracingsState {
  return { items: [], nextNumber: 1 };
}

export function findTracing(state: TracingsState, id: string): Tracing {
  const t = state.items.find((x) => x.id === id);
  if (!t) throw new TracingNotFoundError(`Tracé introuvable : ${id}`);
  return t;
}

// ---------------------------------------------------------------------------
// Géométrie
// ---------------------------------------------------------------------------

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Au décimètre : au-delà, un clic ne veut plus rien dire. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function kmBetween(a: LngLat, b: LngLat): number {
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

export function lengthKm(points: readonly LngLat[]): number {
  return points.slice(1).reduce((sum, p, i) => sum + kmBetween(points[i], p), 0);
}

/** La surface d'un contour, en km² : à plat autour de son premier sommet, assez juste à cette échelle. */
export function areaKm2(outline: readonly LngLat[]): number {
  if (outline.length < 3) return 0;
  const [lng0, lat0] = outline[0];
  const flat = outline.map(([lng, lat]) => [rad(lng - lng0) * EARTH_KM * Math.cos(rad(lat0)), rad(lat - lat0) * EARTH_KM]);
  return Math.abs(flat.reduce((sum, [x, y], i) => { const [x2, y2] = flat[(i + 1) % flat.length]; return sum + x * y2 - x2 * y; }, 0)) / 2;
}

/** Deux côtés du contour se croisent : on ne saurait plus dire ce qui est dedans. */
export function selfCrossing(outline: readonly LngLat[]): boolean {
  const n = outline.length;
  const turn = (a: LngLat, b: LngLat, c: LngLat) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // côtés voisins
      const [a, b, c, d] = [outline[i], outline[(i + 1) % n], outline[j], outline[(j + 1) % n]];
      if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return true;
    }
  }
  return false;
}

/** La surface d'un périmètre en km², ou la longueur d'un itinéraire en km. */
export function measureOf(t: Pick<Tracing, "kind" | "points" | "radiusM" | "line">): { km?: number; areaKm2?: number } {
  if (t.kind === "route") return { km: Math.round(lengthKm(t.line ?? t.points) * 10) / 10 };
  if (t.kind === "roadblock") return {};
  const area = t.radiusM ? Math.PI * (t.radiusM / 1000) ** 2 : areaKm2(t.points);
  return { areaKm2: Math.round(area * 100) / 100 };
}

// ---------------------------------------------------------------------------
// Contrôles
// ---------------------------------------------------------------------------

function text(raw: string | undefined, label: string, max: number): string {
  const v = (raw ?? "").trim();
  if (v.length > max) throw new TracingValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function nameOf(raw: string): string {
  const v = text(raw, "Le nom", TRACING_LIMITS.name);
  if (!v) throw new TracingValidationError("Donnez un nom au tracé : c'est lui qu'on dira à la radio.");
  return v;
}

function path(raw: readonly LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every((x) => typeof x === "number" && Number.isFinite(x)) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) {
      throw new TracingValidationError("Une position se donne en longitude et latitude.");
    }
    const q: LngLat = [round(p[0]), round(p[1])];
    const last = out.at(-1);
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  return out;
}

type Shape = Pick<Tracing, "points" | "radiusM" | "line">;

/** La forme, vérifiée selon la sorte du tracé. */
function shapeOf(kind: TracingKind, raw: Pick<TracingInput, "points" | "radiusM" | "line">): Shape {
  const points = path(raw.points);
  if (raw.radiusM !== undefined && (kind !== "perimeter" || points.length !== 1)) throw new TracingValidationError("Un rayon ne va qu'avec un périmètre tracé en cercle.");
  if (raw.line !== undefined && kind !== "route") throw new TracingValidationError("Seul un itinéraire suit une route.");
  if (kind === "roadblock") {
    if (points.length !== 1) throw new TracingValidationError("Un barrage tient en un point.");
    return { points };
  }
  if (kind === "route") {
    if (points.length < 2) throw new TracingValidationError("Un itinéraire a un départ et une arrivée.");
    if (points.length > TRACING_LIMITS.stops) throw new TracingValidationError(`Un itinéraire a ${TRACING_LIMITS.stops} points de passage au plus.`);
    const line = raw.line && path(raw.line);
    if (line && line.length > TRACING_LIMITS.line) throw new TracingValidationError("La route suivie est trop détaillée.");
    return { points, ...(line && line.length > 1 ? { line } : {}) };
  }
  if (points.length === 1) {
    const r = raw.radiusM;
    if (r === undefined || !Number.isInteger(r) || r < TRACING_LIMITS.radiusMin || r > TRACING_LIMITS.radiusMax) {
      throw new TracingValidationError(`Le rayon d'un périmètre va de ${TRACING_LIMITS.radiusMin} m à ${TRACING_LIMITS.radiusMax / 1000} km.`);
    }
    return { points, radiusM: r };
  }
  // Un contour rendu fermé porte deux fois son premier sommet.
  const [first, last] = [points[0], points.at(-1)!];
  const outline = points.length > 3 && first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points;
  if (outline.length < 3) throw new TracingValidationError("Un contour a trois sommets au moins.");
  if (outline.length > TRACING_LIMITS.outline) throw new TracingValidationError(`Un contour a ${TRACING_LIMITS.outline} sommets au plus.`);
  if (selfCrossing(outline)) throw new TracingValidationError("Le contour se croise : on ne saurait pas ce qui est dedans.");
  return { points: outline };
}

function ruleFor(kind: TracingKind, rule: TracingRule): TracingRule {
  if (!RULES_OF[kind].includes(rule)) throw new TracingValidationError("Cette consigne ne va pas avec ce tracé.");
  return rule;
}

function unitFor(kind: TracingKind, unitId: string | undefined): string | undefined {
  if (unitId && kind === "route") throw new TracingValidationError("Une unité tient un barrage ou un périmètre, pas un itinéraire.");
  return unitId || undefined;
}

// ---------------------------------------------------------------------------
// Gestes
// ---------------------------------------------------------------------------

export function drawTracing(state: TracingsState, input: TracingInput, desk: TracingDesk, actor: TracingActor, at: string, active = false): { state: TracingsState; tracing: Tracing } {
  const name = nameOf(input.name);
  if (state.items.some((t) => t.incidentId === input.incidentId && t.state !== "lifted" && t.name.toLowerCase() === name.toLowerCase())) {
    throw new TracingConflictError(`« ${name} » est déjà sur la carte de cette opération. Donnez un autre nom.`);
  }
  const note = text(input.note, "La remarque", TRACING_LIMITS.note);
  const unitId = unitFor(input.kind, input.unitId);
  const tracing: Tracing = {
    id: `TRC-${state.nextNumber}`,
    incidentId: input.incidentId,
    kind: input.kind,
    rule: ruleFor(input.kind, input.rule),
    name,
    ...shapeOf(input.kind, input),
    state: active ? "active" : "planned",
    desk,
    ...(unitId ? { unitId } : {}),
    ...(note ? { note } : {}),
    steps: [{ step: "drawn", at, ...actor }, ...(active ? [{ step: "active" as const, at, ...actor }] : [])],
  };
  return { state: trimmed({ items: [...state.items, tracing], nextNumber: state.nextNumber + 1 }), tracing };
}

export function editTracing(state: TracingsState, id: string, edit: TracingEdit, actor: TracingActor, at: string): TracingsState {
  const was = findTracing(state, id);
  if (was.state === "lifted") throw new TracingConflictError(`${was.name} est levé : tracez-en un autre.`);
  const { radiusM: _r, line: _l, unitId: _u, note: _n, ...kept } = was;
  const name = edit.name === undefined ? was.name : nameOf(edit.name);
  if (state.items.some((t) => t.id !== id && t.incidentId === was.incidentId && t.state !== "lifted" && t.name.toLowerCase() === name.toLowerCase())) {
    throw new TracingConflictError(`« ${name} » est déjà sur la carte de cette opération. Donnez un autre nom.`);
  }
  // La forme se donne en entier : des points sans leur rayon ne disent plus rien.
  const redrawn = edit.points !== undefined || edit.radiusM !== undefined || edit.line !== undefined;
  const shape: Shape = redrawn
    ? shapeOf(was.kind, { points: edit.points ?? was.points, radiusM: edit.radiusM ?? (edit.points && edit.points.length > 1 ? undefined : was.radiusM), line: edit.line })
    : { points: was.points, ...(was.radiusM ? { radiusM: was.radiusM } : {}), ...(was.line ? { line: was.line } : {}) };
  const moved = redrawn && JSON.stringify([shape.points, shape.radiusM]) !== JSON.stringify([was.points, was.radiusM]);
  const unitId = edit.unitId === undefined ? was.unitId : unitFor(was.kind, edit.unitId);
  const note = edit.note === undefined ? was.note : text(edit.note, "La remarque", TRACING_LIMITS.note);
  return put(state, {
    ...kept,
    ...shape,
    name,
    rule: edit.rule === undefined ? was.rule : ruleFor(was.kind, edit.rule),
    ...(unitId ? { unitId } : {}),
    ...(note ? { note } : {}),
    steps: moved && was.state === "active" ? [...was.steps, { step: "moved", at, ...actor }] : was.steps,
  });
}

/** C'est fait sur le terrain : le tracé vaut pour tous. */
export function placeTracing(state: TracingsState, id: string, actor: TracingActor, at: string): TracingsState {
  const t = findTracing(state, id);
  if (t.state !== "planned") throw new TracingConflictError(t.state === "active" ? `${t.name} est déjà en place.` : `${t.name} est levé : tracez-en un autre.`);
  return put(state, { ...t, state: "active", steps: [...t.steps, { step: "active", at, ...actor }] });
}

export function liftTracing(state: TracingsState, id: string, note: string | undefined, actor: TracingActor, at: string): TracingsState {
  const t = findTracing(state, id);
  if (t.state !== "active") throw new TracingConflictError(t.state === "lifted" ? `${t.name} est déjà levé.` : `${t.name} n'est pas encore en place : effacez-le.`);
  const why = text(note, "La raison", TRACING_LIMITS.note);
  return put(state, { ...t, state: "lifted", steps: [...t.steps, { step: "lifted", at, ...actor, ...(why ? { note: why } : {}) }] });
}

/** Un tracé seulement prévu s'efface : rien n'a existé sur le terrain. */
export function eraseTracing(state: TracingsState, id: string): TracingsState {
  const t = findTracing(state, id);
  if (t.state !== "planned") throw new TracingConflictError(`${t.name} a été en place : il se lève, il ne s'efface pas.`);
  return { ...state, items: state.items.filter((x) => x.id !== id) };
}

function put(state: TracingsState, t: Tracing): TracingsState {
  return { ...state, items: state.items.map((x) => (x.id === t.id ? t : x)) };
}

function trimmed(state: TracingsState): TracingsState {
  let extra = state.items.length - TRACING_LIMITS.items;
  if (extra <= 0) return state;
  return { ...state, items: state.items.filter((t) => t.state !== "lifted" || extra-- <= 0) };
}

/** Un état relu du stockage : ce qui n'est pas un tracé est laissé de côté. */
export function restoreTracingsState(raw: unknown): TracingsState {
  const r = (raw ?? {}) as Partial<TracingsState>;
  const items = (Array.isArray(r.items) ? r.items : []).filter(
    (t): t is Tracing =>
      !!t && typeof t.id === "string" && typeof t.incidentId === "string" && TRACING_KINDS.includes(t.kind) && TRACING_STATES.includes(t.state) &&
      TRACING_DESKS.includes(t.desk) && Array.isArray(t.points) && t.points.length > 0 && Array.isArray(t.steps),
  );
  const highest = items.reduce((m, t) => Math.max(m, Number(t.id.slice(3)) || 0), 0);
  return { items, nextNumber: Math.max(highest + 1, typeof r.nextNumber === "number" ? r.nextNumber : 1) };
}
