// ============================================================================
// IRIS — mouvements de transport (domaine pur)
//
// Un mouvement est un convoi, une rotation ou un transfert engagé pour un
// incident : une nature (logistique, sauvetage, évacuation sanitaire,
// ravitaillement), un libellé, des moyens (véhicules nommés du parc des unités
// et, en clair, ce qui n'y figure pas), un point de départ, une destination,
// un chargement et une durée de trajet prévue.
//
// Il vit en quatre états : prévu → en route → arrivé, ou annulé (motif à
// l'appui) tant qu'il n'est pas arrivé.
//
// Il peut suivre un ITINÉRAIRE tracé sur la carte (`routeId`, ADR 0073) : IRIS
// sait alors par où il passe, et ce qui barre sa route. Sans itinéraire, il ne
// le sait pas et ne le prétend pas.
//
// Il peut RÉPONDRE À UNE DEMANDE (`needId`, ADR 0094) et emporter du matériel
// pris dans les parcs (`loads`) : arrivé, la demande l'est aussi ; annulé, elle
// attend de nouveau et le matériel rentre au parc.
//
// Règles :
//   - au départ, le serveur fixe l'heure de départ et l'heure d'arrivée
//     PRÉVUE (départ + durée) : elle ne bouge plus, c'est contre elle que se
//     mesure le retard ;
//   - en route, un point de situation peut donner une position, un temps
//     restant (qui déplace l'heure d'arrivée ATTENDUE) et une observation ;
//   - la durée prévue ne se change qu'avant le départ : en route, c'est le
//     point de situation qui revoit l'arrivée ;
//   - un mouvement arrivé ou annulé ne se modifie plus.
//
// Ce que l'écran lit en plus (avancement, temps restant, retard, position du
// moment) se CALCULE à la lecture (`observeMovement`), à l'heure du serveur :
// rien de cela n'est saisi ni enregistré.
//
// Chaque fiche garde ses 30 derniers gestes (création, modification, départ,
// point de situation, arrivée, annulation) avec l'auteur et l'heure du
// serveur ; le premier (la création) est toujours gardé.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const TRANSPORT_KINDS = ["logistics", "rescue", "medevac", "supply", "other"] as const;
export type TransportKind = (typeof TRANSPORT_KINDS)[number];

export const TRANSPORT_STATUSES = ["planned", "en_route", "arrived", "cancelled"] as const;
export type TransportStatus = (typeof TRANSPORT_STATUSES)[number];

export const TRANSPORT_LIMITS = {
  labelChars: 120,
  placeChars: 80,
  meansChars: 120,
  cargoChars: 160,
  noteChars: 300,
  /** Véhicules nommés d'un mouvement, au plus. */
  vehicles: 50,
  /** Durée de trajet ou temps restant, en minutes (une semaine au plus). */
  maxMinutes: 10_080,
  /** Gestes gardés par fiche (le premier, la création, est toujours gardé). */
  history: 30,
  /** Mouvements tenus par la station, au plus. */
  total: 5_000,
} as const;

/** L'auteur d'un geste : son matricule et son nom affiché. */
export interface TransportActor {
  username: string;
  name: string;
}

/** Un lieu nommé et sa position [longitude, latitude]. */
export interface TransportPlace {
  label: string;
  ll: [number, number];
}

/** Le dernier point de situation déclaré. */
export interface TransportReport {
  /** Position déclarée, `null` si le point n'en donnait pas. */
  ll: [number, number] | null;
  at: string;
  byName: string;
}

/** Un geste sur une fiche. */
export interface TransportEvent {
  kind: "created" | "changed" | "departed" | "report" | "arrived" | "cancelled";
  at: string;
  by: string;
  byName: string;
  /** `changed` : les champs modifiés. */
  fields?: string[];
  /** `report`, `cancelled` : l'observation ou le motif. */
  note?: string;
  /** `report` : le temps restant annoncé, en minutes. */
  etaMin?: number;
  /** `report` : la position annoncée. */
  ll?: [number, number];
}

/** Le côté qui a inscrit un mouvement (`shared/sides.ts`). */
export type TransportSide = "military" | "civil";

/** Du matériel pris dans un parc pour ce convoi : il est engagé sur l'opération (`AF-n`). */
export interface TransportLoad {
  engagementId: string;
  /** L'article du parc (`EQ-n`). */
  itemId: string;
  label: string;
  qty: number;
  /** L'unité dont il sort. */
  unitId: string;
  unitName: string;
}

/** Un mouvement de transport. */
export interface TransportRecord {
  /** `TR-n`. */
  id: string;
  /** Qui l'a inscrit ; absent : les militaires. */
  side?: TransportSide;
  /** La demande à laquelle il répond (`REQ-n`). */
  needId?: string;
  /** Il répond à une demande civile : les civils de l'opération le voient venir, sans ce qu'il dit des moyens militaires. */
  forCivil?: boolean;
  /** Le matériel pris dans les parcs pour lui. */
  loads?: TransportLoad[];
  incidentId: string;
  kind: TransportKind;
  label: string;
  /** Moyens en clair (ce que le parc des unités ne nomme pas : hélicoptère, camions loués…). */
  means: string;
  /** Véhicules nommés (`VH-n`) du parc des unités. */
  vehicleIds: string[];
  origin: TransportPlace;
  destination: TransportPlace;
  /** L'itinéraire suivi (`TRC-n`), quand il est connu. */
  routeId?: string;
  cargo: string;
  note: string;
  /** Durée de trajet prévue, en minutes. */
  durationMin: number;
  status: TransportStatus;
  /** Heure du départ, `null` avant. */
  departAt: string | null;
  /** Heure d'arrivée prévue au départ (départ + durée) : la référence du retard. */
  plannedEtaAt: string | null;
  /** Heure d'arrivée attendue, revue par les points de situation. */
  etaAt: string | null;
  arrivedAt: string | null;
  cancelledAt: string | null;
  cancelNote: string;
  lastReport: TransportReport | null;
  createdAt: string;
  updatedAt: string;
  history: TransportEvent[];
  /** Fiche de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

export interface TransportState {
  movements: TransportRecord[];
  seq: number;
}

export const emptyTransportState = (): TransportState => ({ movements: [], seq: 0 });

/** Saisie refusée (400). */
export class TransportValidationError extends Error {}
/** Mouvement, incident ou véhicule inconnu (404). */
export class TransportNotFoundError extends Error {}
/** Le convoi est conduit par l'autre côté (403). */
export class TransportSideError extends Error {}
/** Geste impossible dans l'état du mouvement (409). */
export class TransportStateError extends Error {}

/** Ce qu'une requête peut porter, avant lecture. */
export interface TransportInput {
  incidentId?: unknown;
  kind?: unknown;
  label?: unknown;
  means?: unknown;
  vehicleIds?: unknown;
  origin?: unknown;
  destination?: unknown;
  routeId?: unknown;
  cargo?: unknown;
  note?: unknown;
  durationMin?: unknown;
}

/** Les champs lus et nettoyés ; une clé absente n'est pas touchée. */
export type TransportFields = Partial<{
  incidentId: string;
  kind: TransportKind;
  label: string;
  means: string;
  vehicleIds: string[];
  origin: TransportPlace;
  destination: TransportPlace;
  /** Vide : le convoi ne suit plus d'itinéraire tracé. */
  routeId: string;
  cargo: string;
  note: string;
  durationMin: number;
}>;

/** Un point de situation, avant lecture. */
export interface ReportInput {
  ll?: unknown;
  etaMin?: unknown;
  note?: unknown;
}

/** Le contexte d'un geste : l'heure du serveur et son auteur. */
export interface TransportContext {
  at: string;
  actor: TransportActor;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function text(value: unknown, label: string, max: number, required: boolean): string {
  if (typeof value !== "string") throw new TransportValidationError(`${label} : texte attendu.`);
  const v = clean(value);
  if (required && !v) throw new TransportValidationError(`${label} : obligatoire.`);
  if (v.length > max) throw new TransportValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function minutes(value: unknown, label: string, min: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new TransportValidationError(`${label} : nombre entier de minutes attendu.`);
  if (value < min || value > TRANSPORT_LIMITS.maxMinutes) throw new TransportValidationError(`${label} : entre ${min} et ${TRANSPORT_LIMITS.maxMinutes} minutes.`);
  return value;
}

function position(value: unknown, label: string): [number, number] {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((n) => typeof n === "number" && Number.isFinite(n))) {
    throw new TransportValidationError(`${label} : [longitude, latitude] attendue.`);
  }
  const [lon, lat] = value as [number, number];
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new TransportValidationError(`${label} : position hors du globe.`);
  return [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6];
}

function place(value: unknown, label: string): TransportPlace {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TransportValidationError(`${label} : un lieu nommé et sa position attendus.`);
  const v = value as { label?: unknown; ll?: unknown };
  return { label: text(v.label, label, TRANSPORT_LIMITS.placeChars, true), ll: position(v.ll, label) };
}

function vehicleIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((x) => typeof x === "string")) throw new TransportValidationError("Véhicules : liste d'identifiants attendue.");
  const ids = [...new Set((value as string[]).map((x) => x.trim()).filter(Boolean))];
  if (ids.length > TRANSPORT_LIMITS.vehicles) throw new TransportValidationError(`Véhicules : ${TRANSPORT_LIMITS.vehicles} au plus.`);
  return ids;
}

/** Lit et nettoie une saisie ; une clé absente (ou `undefined`) n'est pas touchée. */
export function readTransportInput(input: TransportInput): TransportFields {
  const out: TransportFields = {};
  if (input.incidentId !== undefined) out.incidentId = text(input.incidentId, "Incident", 40, true);
  if (input.kind !== undefined) {
    if (!TRANSPORT_KINDS.includes(input.kind as TransportKind)) throw new TransportValidationError("Nature inconnue.");
    out.kind = input.kind as TransportKind;
  }
  if (input.label !== undefined) out.label = text(input.label, "Libellé", TRANSPORT_LIMITS.labelChars, true);
  if (input.means !== undefined) out.means = text(input.means, "Moyens", TRANSPORT_LIMITS.meansChars, false);
  if (input.vehicleIds !== undefined) out.vehicleIds = vehicleIds(input.vehicleIds);
  if (input.origin !== undefined) out.origin = place(input.origin, "Départ");
  if (input.destination !== undefined) out.destination = place(input.destination, "Destination");
  if (input.routeId !== undefined) out.routeId = text(input.routeId, "Itinéraire", 40, false);
  if (input.cargo !== undefined) out.cargo = text(input.cargo, "Chargement", TRANSPORT_LIMITS.cargoChars, false);
  if (input.note !== undefined) out.note = text(input.note, "Observation", TRANSPORT_LIMITS.noteChars, false);
  if (input.durationMin !== undefined) out.durationMin = minutes(input.durationMin, "Durée prévue", 1);
  return out;
}

/** Lit un point de situation : au moins une position, un temps restant ou une observation. */
export function readReport(input: ReportInput): { ll?: [number, number]; etaMin?: number; note?: string } {
  const out: { ll?: [number, number]; etaMin?: number; note?: string } = {};
  if (input.ll !== undefined) out.ll = position(input.ll, "Position");
  if (input.etaMin !== undefined) out.etaMin = minutes(input.etaMin, "Temps restant", 0);
  if (input.note !== undefined) {
    const note = text(input.note, "Observation", TRANSPORT_LIMITS.noteChars, false);
    if (note) out.note = note;
  }
  if (out.ll === undefined && out.etaMin === undefined && out.note === undefined) {
    throw new TransportValidationError("Un point de situation donne une position, un temps restant ou une observation.");
  }
  return out;
}

function withEvent(history: TransportEvent[], event: TransportEvent): TransportEvent[] {
  const next = [...history, event];
  if (next.length <= TRANSPORT_LIMITS.history) return next;
  // La création reste ; les gestes les plus anciens après elle s'en vont.
  return [next[0], ...next.slice(next.length - TRANSPORT_LIMITS.history + 1)];
}

const by = (ctx: TransportContext) => ({ at: ctx.at, by: ctx.actor.username, byName: ctx.actor.name });
const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();

function find(state: TransportState, id: string): TransportRecord {
  const m = state.movements.find((x) => x.id === id);
  if (!m) throw new TransportNotFoundError(`Mouvement ${id} introuvable.`);
  return m;
}

function put(state: TransportState, next: TransportRecord): TransportState {
  // Une fiche de démonstration touchée par un opérateur devient la sienne : elle reste quand la démonstration s'en va.
  delete next.seeded;
  return { ...state, movements: state.movements.map((m) => (m.id === next.id ? next : m)) };
}

function depart(m: TransportRecord, ctx: TransportContext): TransportRecord {
  const eta = plus(ctx.at, m.durationMin);
  return {
    ...m,
    status: "en_route",
    departAt: ctx.at,
    plannedEtaAt: eta,
    etaAt: eta,
    updatedAt: ctx.at,
    history: withEvent(m.history, { kind: "departed", ...by(ctx) }),
  };
}

/** Ce qu'il emporte, en clair : « Tentes × 40, Couvertures × 200 ». */
export const cargoOf = (loads: readonly Pick<TransportLoad, "label" | "qty">[]): string =>
  loads.map((l) => `${l.label} × ${l.qty}`).join(", ").slice(0, TRANSPORT_LIMITS.cargoChars);

/** Ce qui manque à une saisie pour inscrire un mouvement : vérifié avant de prendre du matériel dans un parc. */
export function assertComplete(state: TransportState, fields: TransportFields): asserts fields is TransportFields & Required<Pick<TransportFields, "incidentId" | "label" | "origin" | "destination" | "durationMin">> {
  if (fields.incidentId === undefined) throw new TransportValidationError("Incident : obligatoire.");
  if (fields.label === undefined) throw new TransportValidationError("Libellé : obligatoire.");
  if (fields.origin === undefined) throw new TransportValidationError("Départ : obligatoire.");
  if (fields.destination === undefined) throw new TransportValidationError("Destination : obligatoire.");
  if (fields.durationMin === undefined) throw new TransportValidationError("Durée prévue : obligatoire.");
  if (state.movements.length >= TRANSPORT_LIMITS.total) throw new TransportStateError(`La station tient déjà ${TRANSPORT_LIMITS.total} mouvements.`);
}

/** Inscrit un mouvement, prévu, ou parti à l'instant si `departNow`. */
export function createMovement(
  state: TransportState,
  fields: TransportFields,
  ctx: TransportContext & { departNow?: boolean; side?: TransportSide; needId?: string; forCivil?: boolean; loads?: TransportLoad[] },
): { state: TransportState; movement: TransportRecord } {
  assertComplete(state, fields);
  const loads = ctx.loads ?? [];

  const seq = state.seq + 1;
  let movement: TransportRecord = {
    id: `TR-${seq}`,
    side: ctx.side ?? "military",
    ...(ctx.needId ? { needId: ctx.needId } : {}),
    ...(ctx.forCivil ? { forCivil: true } : {}),
    ...(loads.length > 0 ? { loads } : {}),
    incidentId: fields.incidentId,
    kind: fields.kind ?? "logistics",
    label: fields.label,
    means: fields.means ?? "",
    vehicleIds: fields.vehicleIds ?? [],
    origin: fields.origin,
    destination: fields.destination,
    ...(fields.routeId ? { routeId: fields.routeId } : {}),
    cargo: fields.cargo || cargoOf(loads),
    note: fields.note ?? "",
    durationMin: fields.durationMin,
    status: "planned",
    departAt: null,
    plannedEtaAt: null,
    etaAt: null,
    arrivedAt: null,
    cancelledAt: null,
    cancelNote: "",
    lastReport: null,
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [{ kind: "created", ...by(ctx) }],
  };
  if (ctx.departNow) movement = depart(movement, ctx);
  return { state: { movements: [...state.movements, movement], seq }, movement };
}

const CHANGEABLE = ["kind", "label", "means", "vehicleIds", "origin", "destination", "routeId", "cargo", "note", "durationMin"] as const;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function open(m: TransportRecord): void {
  if (m.status === "arrived") throw new TransportStateError(`${m.label} est arrivé : la fiche ne se modifie plus.`);
  if (m.status === "cancelled") throw new TransportStateError(`${m.label} est annulé : la fiche ne se modifie plus.`);
}

/** Modifie un mouvement prévu ou en route. Rend l'état inchangé si rien ne change. */
export function updateMovement(
  state: TransportState,
  id: string,
  fields: TransportFields,
  ctx: TransportContext,
): { state: TransportState; movement: TransportRecord } {
  const current = find(state, id);
  open(current);
  if (fields.incidentId !== undefined && fields.incidentId !== current.incidentId) {
    throw new TransportValidationError("Un mouvement reste sur son incident : annulez-le et inscrivez-en un autre.");
  }
  const next: TransportRecord = { ...current };
  const changed: string[] = [];
  for (const key of CHANGEABLE) {
    const value = fields[key];
    if (value === undefined || equal(value, key === "routeId" ? (current.routeId ?? "") : current[key])) continue;
    (next as unknown as Record<string, unknown>)[key] = value;
    changed.push(key);
  }
  if (changed.includes("durationMin") && current.status === "en_route") {
    throw new TransportStateError(`${current.label} est en route : revoyez son arrivée par un point de situation.`);
  }
  if (changed.length === 0) return { state, movement: current };
  if (!next.routeId) delete next.routeId;
  next.updatedAt = ctx.at;
  next.history = withEvent(current.history, { kind: "changed", ...by(ctx), fields: changed });
  return { state: put(state, next), movement: next };
}

/** Le départ d'un mouvement prévu. */
export function departMovement(state: TransportState, id: string, ctx: TransportContext): { state: TransportState; movement: TransportRecord } {
  const current = find(state, id);
  if (current.status !== "planned") throw new TransportStateError(`${current.label} n'est pas en attente de départ.`);
  const next = depart(current, ctx);
  return { state: put(state, next), movement: next };
}

/** Un point de situation sur un mouvement en route. */
export function reportMovement(
  state: TransportState,
  id: string,
  report: { ll?: [number, number]; etaMin?: number; note?: string },
  ctx: TransportContext,
): { state: TransportState; movement: TransportRecord } {
  const current = find(state, id);
  if (current.status !== "en_route") throw new TransportStateError(`${current.label} n'est pas en route : pas de point de situation.`);
  const next: TransportRecord = { ...current, updatedAt: ctx.at };
  if (report.ll !== undefined) next.lastReport = { ll: report.ll, at: ctx.at, byName: ctx.actor.name };
  else next.lastReport = { ll: current.lastReport?.ll ?? null, at: ctx.at, byName: ctx.actor.name };
  if (report.etaMin !== undefined) next.etaAt = plus(ctx.at, report.etaMin);
  next.history = withEvent(current.history, {
    kind: "report",
    ...by(ctx),
    ...(report.note !== undefined ? { note: report.note } : {}),
    ...(report.etaMin !== undefined ? { etaMin: report.etaMin } : {}),
    ...(report.ll !== undefined ? { ll: report.ll } : {}),
  });
  return { state: put(state, next), movement: next };
}

/** L'arrivée d'un mouvement en route. */
export function arriveMovement(state: TransportState, id: string, ctx: TransportContext): { state: TransportState; movement: TransportRecord } {
  const current = find(state, id);
  if (current.status !== "en_route") throw new TransportStateError(`${current.label} n'est pas en route.`);
  const next: TransportRecord = {
    ...current,
    status: "arrived",
    arrivedAt: ctx.at,
    etaAt: ctx.at,
    updatedAt: ctx.at,
    history: withEvent(current.history, { kind: "arrived", ...by(ctx) }),
  };
  return { state: put(state, next), movement: next };
}

/** Annule un mouvement prévu ou en route, motif à l'appui. */
export function cancelMovement(state: TransportState, id: string, reason: unknown, ctx: TransportContext): { state: TransportState; movement: TransportRecord } {
  const current = find(state, id);
  open(current);
  const note = text(reason, "Motif", TRANSPORT_LIMITS.noteChars, true);
  const next: TransportRecord = {
    ...current,
    status: "cancelled",
    cancelledAt: ctx.at,
    cancelNote: note,
    updatedAt: ctx.at,
    history: withEvent(current.history, { kind: "cancelled", ...by(ctx), note }),
  };
  return { state: put(state, next), movement: next };
}

/** Retire les mouvements d'un incident supprimé ; rend combien. */
export function removeIncidentMovements(state: TransportState, incidentId: string): { state: TransportState; removed: number } {
  const movements = state.movements.filter((m) => m.incidentId !== incidentId);
  return { state: { ...state, movements }, removed: state.movements.length - movements.length };
}

// --- lecture : avancement, temps restant, retard, position du moment ---------

/** Une position relevée par un traceur posé sur l'un des véhicules. */
export interface TrackerFix {
  ll: [number, number];
  at: string;
}

/** La position du moment d'un mouvement en route, et d'où elle vient. */
export interface MovementPosition {
  ll: [number, number];
  at: string;
  /** `tracker` : un boîtier ; `report` : un point de situation ; `estimate` : calculée à l'heure, le long de l'itinéraire suivi ou en ligne droite. */
  source: "tracker" | "report" | "estimate";
}

export interface MovementReading {
  /** 0 à 100 ; un mouvement en route plafonne à 99 tant que son arrivée n'est pas déclarée. */
  progress: number;
  /** Sur quoi l'avancement repose : la distance restante, ou le temps écoulé. */
  progressBasis: "position" | "time" | "none";
  /** Minutes avant l'arrivée attendue (la durée prévue avant le départ, 0 une fois arrivé ou annulé). */
  etaMin: number;
  /** Minutes de retard sur l'arrivée prévue au départ. */
  delayMin: number;
  /** En route, l'heure d'arrivée attendue est passée. */
  overdue: boolean;
  /** En route seulement. */
  position: MovementPosition | null;
}

const RAD = Math.PI / 180;

/** Distance en kilomètres sur la sphère. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Le point atteint après cette part du chemin (0 à 1), mesurée en distance. */
export function pointAlong(path: readonly [number, number][], share: number): [number, number] {
  const legs = path.slice(1).map((p, i) => distanceKm(path[i], p));
  let left = legs.reduce((sum, km) => sum + km, 0) * clamp(share, 0, 1);
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i] || i === legs.length - 1) {
      const t = legs[i] === 0 ? 0 : clamp(left / legs[i], 0, 1);
      return [round6(path[i][0] + (path[i + 1][0] - path[i][0]) * t), round6(path[i][1] + (path[i + 1][1] - path[i][1]) * t)];
    }
    left -= legs[i];
  }
  return path[0];
}

/**
 * Ce que l'écran lit d'un mouvement à l'heure `now` ; `fix` : la dernière
 * position d'un traceur de ses véhicules ; `road` : le morceau d'itinéraire
 * qu'il suit entre son départ et sa destination, s'il est connu.
 */
export function observeMovement(m: TransportRecord, now: Date, fix: TrackerFix | null = null, road: readonly [number, number][] = []): MovementReading {
  const t = now.getTime();
  const minutesTo = (iso: string | null) => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - t) / 60_000)) : 0);
  const delay = (endMs: number) => (m.plannedEtaAt ? Math.max(0, Math.round((endMs - Date.parse(m.plannedEtaAt)) / 60_000)) : 0);
  // La part de distance parcourue jusqu'à un point déclaré, ou `null` sans distance à parcourir.
  const travelled = (ll: [number, number]): number | null => {
    const total = distanceKm(m.origin.ll, m.destination.ll);
    if (total < 0.05) return null;
    return clamp(1 - distanceKm(ll, m.destination.ll) / total, 0, 1);
  };
  const reported = (ll: [number, number] | null) => (ll === null ? null : travelled(ll));

  if (m.status === "planned") return { progress: 0, progressBasis: "none", etaMin: m.durationMin, delayMin: 0, overdue: false, position: null };
  if (m.status === "arrived") {
    return { progress: 100, progressBasis: "position", etaMin: 0, delayMin: m.arrivedAt ? delay(Date.parse(m.arrivedAt)) : 0, overdue: false, position: null };
  }
  if (m.status === "cancelled") {
    const share = reported(m.lastReport?.ll ?? null);
    return { progress: share === null ? 0 : Math.round(share * 100), progressBasis: share === null ? "none" : "position", etaMin: 0, delayMin: 0, overdue: false, position: null };
  }

  // En route : la position la plus récente entre le traceur et le dernier point déclaré.
  const etaMs = m.etaAt ? Date.parse(m.etaAt) : t;
  const departMs = m.departAt ? Date.parse(m.departAt) : t;
  const report = m.lastReport?.ll ? { ll: m.lastReport.ll, at: m.lastReport.at } : null;
  let known: MovementPosition | null = null;
  if (fix && (!report || Date.parse(fix.at) >= Date.parse(report.at))) known = { ...fix, source: "tracker" };
  else if (report) known = { ...report, source: "report" };

  const share = known ? travelled(known.ll) : null;
  let progress: number;
  let basis: MovementReading["progressBasis"];
  let position: MovementPosition;
  if (known && share !== null) {
    progress = share;
    basis = "position";
    position = known;
  } else {
    // Sans position connue : l'heure dit où il devrait être, sur son itinéraire, sinon sur la ligne droite.
    progress = etaMs > departMs ? clamp((t - departMs) / (etaMs - departMs), 0, 1) : 1;
    basis = "time";
    position = known ?? {
      ll: pointAlong([m.origin.ll, ...road, m.destination.ll], progress),
      at: now.toISOString(),
      source: "estimate",
    };
  }
  return {
    progress: Math.min(99, Math.round(progress * 100)),
    progressBasis: basis,
    etaMin: minutesTo(m.etaAt),
    delayMin: delay(Math.max(etaMs, t)),
    overdue: t > etaMs,
    position,
  };
}

const STATUS_ORDER: Record<TransportStatus, number> = { en_route: 0, planned: 1, arrived: 2, cancelled: 3 };

/** En route d'abord (la plus proche arrivée en tête), puis prévus (les plus anciens d'abord), puis arrivés et annulés (les plus récents d'abord). */
export function compareMovements(a: TransportRecord, b: TransportRecord): number {
  const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (s !== 0) return s;
  if (a.status === "en_route") return (a.etaAt ?? "").localeCompare(b.etaAt ?? "") || a.id.localeCompare(b.id);
  if (a.status === "planned") return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  return b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
}

function isPlace(x: unknown): x is TransportPlace {
  if (!x || typeof x !== "object") return false;
  const p = x as Record<string, unknown>;
  return typeof p.label === "string" && Array.isArray(p.ll) && p.ll.length === 2 && p.ll.every((n) => typeof n === "number");
}

function isRecord(x: unknown): x is TransportRecord {
  if (!x || typeof x !== "object") return false;
  const m = x as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    /^TR-\d+$/.test(m.id) &&
    typeof m.incidentId === "string" &&
    TRANSPORT_KINDS.includes(m.kind as TransportKind) &&
    typeof m.label === "string" &&
    isPlace(m.origin) &&
    isPlace(m.destination) &&
    typeof m.durationMin === "number" &&
    TRANSPORT_STATUSES.includes(m.status as TransportStatus) &&
    typeof m.createdAt === "string" &&
    Array.isArray(m.history)
  );
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

const isLoad = (x: unknown): x is TransportLoad => {
  const l = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
  return ["engagementId", "itemId", "label", "unitId", "unitName"].every((k) => typeof l[k] === "string") && typeof l.qty === "number" && l.qty > 0;
};

/** Relit un état enregistré : les entrées illisibles ou en double sont écartées. */
export function restoreTransportState(raw: unknown): TransportState {
  if (!raw || typeof raw !== "object") return emptyTransportState();
  const r = raw as { movements?: unknown; seq?: unknown };
  const seen = new Set<string>();
  const movements: TransportRecord[] = [];
  for (const m of Array.isArray(r.movements) ? r.movements : []) {
    if (!isRecord(m) || seen.has(m.id)) continue;
    seen.add(m.id);
    const report = m.lastReport && typeof m.lastReport === "object" && typeof m.lastReport.at === "string" ? m.lastReport : null;
    movements.push({
      ...m,
      side: m.side === "civil" ? "civil" : "military",
      needId: typeof m.needId === "string" && m.needId ? m.needId : undefined,
      forCivil: m.forCivil === true ? true : undefined,
      loads: Array.isArray(m.loads) && m.loads.some(isLoad) ? m.loads.filter(isLoad) : undefined,
      means: typeof m.means === "string" ? m.means : "",
      vehicleIds: Array.isArray(m.vehicleIds) ? m.vehicleIds.filter((x): x is string => typeof x === "string") : [],
      routeId: typeof m.routeId === "string" && m.routeId ? m.routeId : undefined,
      cargo: typeof m.cargo === "string" ? m.cargo : "",
      note: typeof m.note === "string" ? m.note : "",
      departAt: str(m.departAt),
      plannedEtaAt: str(m.plannedEtaAt),
      etaAt: str(m.etaAt),
      arrivedAt: str(m.arrivedAt),
      cancelledAt: str(m.cancelledAt),
      cancelNote: typeof m.cancelNote === "string" ? m.cancelNote : "",
      lastReport: report ? { ll: Array.isArray(report.ll) ? report.ll : null, at: report.at, byName: typeof report.byName === "string" ? report.byName : "" } : null,
      updatedAt: typeof m.updatedAt === "string" ? m.updatedAt : m.createdAt,
    });
  }
  const top = Math.max(0, ...movements.map((m) => parseInt(m.id.slice(3), 10)));
  const seq = typeof r.seq === "number" && Number.isInteger(r.seq) ? Math.max(r.seq, top) : top;
  return { movements, seq };
}
