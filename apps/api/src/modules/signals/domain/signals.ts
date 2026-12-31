// ============================================================================
// IRIS — les signalements : ce qu'on a vu, avant que ce soit un incident
//
// Déclarer un incident engage le commandement ; signaler, non. Celui qui voit
// quelque chose et n'a pas le droit de déclarer l'écrit ici ; ceux qui ont ce
// droit le lisent et tranchent :
//
//   confirmer   il devient un incident ;
//   rattacher   c'est l'incident déjà ouvert, vu d'ailleurs ;
//   écarter     avec la raison, que lira celui qui a signalé.
//
// Confirmer demande un second regard : on ne confirme pas ce qu'on a signalé.
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

export const SIGNAL_SEVERITIES = ["high", "medium", "low"] as const;
export type SignalSeverity = (typeof SIGNAL_SEVERITIES)[number];

/** D'où vient l'information : vue sur place, rapportée par quelqu'un, reçue d'un partenaire. */
export const SIGNAL_SOURCES = ["seen", "told", "partner"] as const;
export type SignalSource = (typeof SIGNAL_SOURCES)[number];

export const SIGNAL_STATES = ["pending", "confirmed", "attached", "rejected"] as const;
export type SignalState = (typeof SIGNAL_STATES)[number];

export const SIGNAL_LIMITS = { title: 120, desc: 1000, place: 160, note: 400, items: 5000 } as const;

export interface SignalDecision {
  by: string;
  byName: string;
  /** ISO 8601. */
  at: string;
  note?: string;
}

export interface Signal {
  id: string;
  state: SignalState;
  /** Identifiant d'un type du catalogue des incidents. */
  type: string;
  title: string;
  desc: string;
  sev: SignalSeverity;
  source: SignalSource;
  region: string;
  place: string;
  /** [lng, lat] */
  ll: [number, number];
  by: string;
  byName: string;
  /** Rôle tenu par celui qui signale. */
  byRole: string;
  at: string;
  decision?: SignalDecision;
  /** L'incident ouvert, ou celui auquel le signalement est rattaché. */
  incidentId?: string;
  seeded?: boolean;
}

export interface SignalsState {
  items: Signal[];
  seq: number;
}

export interface SignalInput {
  type: string;
  title: string;
  desc?: string;
  sev: string;
  source: string;
  region: string;
  place?: string;
  ll: number[];
}

export class SignalValidationError extends Error {}
export class SignalNotFoundError extends Error {}
export class SignalStateError extends Error {}

export function emptySignalsState(): SignalsState {
  return { items: [], seq: 0 };
}

export const signalId = (n: number) => `SIG-${String(n).padStart(3, "0")}`;

function text(value: string | undefined, max: number, what: string, required: boolean): string {
  const v = (value ?? "").trim();
  if (required && !v) throw new SignalValidationError(`${what} : à remplir.`);
  if (v.length > max) throw new SignalValidationError(`${what} : ${max} caractères au plus.`);
  return v;
}

function oneOf<T extends string>(value: string, allowed: readonly T[], what: string): T {
  if ((allowed as readonly string[]).includes(value)) return value as T;
  throw new SignalValidationError(`${what} inconnue : ${value}`);
}

function point(ll: readonly number[]): [number, number] {
  const [lng, lat] = ll;
  if (ll.length !== 2 || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) {
    throw new SignalValidationError("Le point sur la carte est à placer.");
  }
  return [lng, lat];
}

export function sendSignal(state: SignalsState, input: SignalInput, author: { by: string; byName: string; byRole: string }, at: string): { state: SignalsState; signal: Signal } {
  const signal: Signal = {
    id: signalId(state.seq + 1),
    state: "pending",
    type: text(input.type, 60, "Le type", true),
    title: text(input.title, SIGNAL_LIMITS.title, "Le titre", true),
    desc: text(input.desc, SIGNAL_LIMITS.desc, "La description", false),
    sev: oneOf(input.sev, SIGNAL_SEVERITIES, "Gravité"),
    source: oneOf(input.source, SIGNAL_SOURCES, "Source"),
    region: text(input.region, 80, "La région", true),
    place: text(input.place, SIGNAL_LIMITS.place, "Le lieu", false),
    ll: point(input.ll),
    ...author,
    at,
  };
  // Le registre garde les plus récents : un signalement tranché depuis longtemps n'est plus à lire ici, le journal d'audit le garde.
  return { state: { items: [signal, ...state.items].slice(0, SIGNAL_LIMITS.items), seq: state.seq + 1 }, signal };
}

/** Le signalement en attente que `by` peut trancher. */
export function decidable(state: SignalsState, id: string, by: string): Signal {
  const s = state.items.find((x) => x.id === id);
  if (!s) throw new SignalNotFoundError(`Signalement inconnu : ${id}`);
  if (s.state !== "pending") throw new SignalStateError(`${id} a déjà reçu sa réponse.`);
  if (s.by.toLowerCase() === by.toLowerCase()) throw new SignalStateError("On ne confirme pas ce qu'on a signalé : un autre regard tranche.");
  return s;
}

export function decideSignal(
  state: SignalsState,
  id: string,
  outcome: { state: Exclude<SignalState, "pending">; incidentId?: string; note?: string },
  who: { by: string; byName: string },
  at: string,
): { state: SignalsState; signal: Signal } {
  const s = decidable(state, id, who.by);
  const note = text(outcome.note, SIGNAL_LIMITS.note, outcome.state === "rejected" ? "La raison" : "La note", outcome.state === "rejected");
  const signal: Signal = {
    ...s,
    state: outcome.state,
    decision: { ...who, at, ...(note ? { note } : {}) },
    ...(outcome.incidentId ? { incidentId: outcome.incidentId } : {}),
  };
  return { state: { ...state, items: state.items.map((x) => (x.id === id ? signal : x)) }, signal };
}

/** Relit un état enregistré ; ce qui n'a pas la forme attendue est laissé de côté. */
export function restoreSignalsState(raw: unknown): SignalsState {
  const o = (raw ?? {}) as Partial<SignalsState>;
  const items = (Array.isArray(o.items) ? o.items : []).filter(
    (s): s is Signal =>
      typeof s?.id === "string" && typeof s.title === "string" && typeof s.region === "string" && Array.isArray(s.ll) &&
      (SIGNAL_STATES as readonly string[]).includes(s.state),
  );
  const highest = items.reduce((max, s) => Math.max(max, Number.parseInt(s.id.replace(/^SIG-/, ""), 10) || 0), 0);
  return { items, seq: Math.max(typeof o.seq === "number" ? o.seq : 0, highest) };
}
