// ============================================================================
// IRIS — la main courante d'une opération (ADR 0090)
//
// Ce qui s'est passé et ce qui a été fait, à l'heure où cela a eu lieu, écrit
// par ceux qui conduisent. Une ligne est numérotée dans son opération. Elle ne
// s'efface pas : elle se corrige en gardant ce qui était écrit, ou se raye avec
// un motif. L'opération close, plus rien ne s'y ajoute.
//
// Chaque côté tient la sienne, et choisit ce que l'autre en lit.
//
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

export const LOG_AUDIENCES = ["side", "all"] as const;
export type LogAudience = (typeof LOG_AUDIENCES)[number];
export type LogSide = "military" | "civil";

export const LOG_LIMITS = { text: 800, source: 80, reason: 200, revisions: 20, entries: 50_000 } as const;
/** Une montre de poste avance parfois d'une minute ou deux. */
export const LOG_AHEAD_MS = 2 * 60_000;

/** Ce qu'une ligne dit. */
export interface LogText {
  /** L'heure de l'événement ou de l'action (ISO 8601), pas celle de la saisie. */
  at: string;
  /** Ce qui s'est passé. */
  event?: string;
  /** Ce qui a été fait, ou décidé. */
  action?: string;
  /** D'où on le tient : « Radio, équipe de Tizi N'Test ». */
  source?: string;
}

export interface LogActor {
  by: string;
  byName: string;
  byRole: string;
}

/** Ce que la ligne disait avant une correction, et qui l'a corrigée. */
export interface LogRevision extends LogText {
  /** Heure de la correction (ISO 8601). */
  revisedAt: string;
  revisedBy: string;
  revisedByName: string;
}

export interface LogStrike {
  at: string;
  by: string;
  byName: string;
  reason: string;
}

export interface LogEntry extends LogText, LogActor {
  id: string;
  /** Son numéro dans la main courante de son opération. */
  n: number;
  incidentId: string;
  side: LogSide;
  audience: LogAudience;
  /** Heure de la saisie (ISO 8601). */
  recordedAt: string;
  /** De la plus ancienne à la plus récente. */
  revisions?: LogRevision[];
  struck?: LogStrike;
  seeded?: boolean;
}

export interface LogbookState {
  entries: LogEntry[];
  seq: number;
}

export interface LogInput {
  at: string;
  event?: string;
  action?: string;
  source?: string;
  audience?: string;
}

export class LogValidationError extends Error {}
export class LogNotFoundError extends Error {}

export function emptyLogbook(): LogbookState {
  return { entries: [], seq: 0 };
}

const line = (v: string | undefined, max: number): string | undefined => v?.trim().slice(0, max) || undefined;

function readText(input: LogInput, now: string): LogText {
  const t = Date.parse(input.at);
  if (Number.isNaN(t)) throw new LogValidationError("Donnez l'heure de l'événement.");
  if (t > Date.parse(now) + LOG_AHEAD_MS) throw new LogValidationError("Une main courante dit ce qui a eu lieu : cette heure est à venir.");
  const event = line(input.event, LOG_LIMITS.text);
  const action = line(input.action, LOG_LIMITS.text);
  if (!event && !action) throw new LogValidationError("Dites ce qui s'est passé, ou ce qui a été fait.");
  const source = line(input.source, LOG_LIMITS.source);
  return { at: new Date(t).toISOString(), ...(event ? { event } : {}), ...(action ? { action } : {}), ...(source ? { source } : {}) };
}

function readAudience(value: string | undefined, fallback: LogAudience): LogAudience {
  if (value === undefined) return fallback;
  if (!LOG_AUDIENCES.includes(value as LogAudience)) throw new LogValidationError("Dites qui lit cette ligne : votre côté, ou tous.");
  return value as LogAudience;
}

export function findEntry(state: LogbookState, id: string): LogEntry {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) throw new LogNotFoundError(`Ligne introuvable : ${id}`);
  return entry;
}

const put = (state: LogbookState, entry: LogEntry): LogbookState => ({ ...state, entries: state.entries.map((e) => (e.id === entry.id ? entry : e)) });

/** Inscrit une ligne. Par défaut, chaque côté garde la sienne. */
export function recordEntry(state: LogbookState, incidentId: string, input: LogInput, side: LogSide, by: LogActor, now: string): { state: LogbookState; entry: LogEntry } {
  if (state.entries.length >= LOG_LIMITS.entries) throw new LogValidationError("Le registre des mains courantes est plein : prévenez l'administration.");
  const seq = state.seq + 1;
  const n = 1 + Math.max(0, ...state.entries.filter((e) => e.incidentId === incidentId && e.side === side).map((e) => e.n));
  const entry: LogEntry = { id: `MC-${seq}`, n, incidentId, side, audience: readAudience(input.audience, "side"), ...readText(input, now), ...by, recordedAt: now };
  return { state: { entries: [...state.entries, entry], seq }, entry };
}

/** Corrige une ligne ; ce qu'elle disait reste lisible. */
export function amendEntry(state: LogbookState, id: string, input: LogInput, by: LogActor, now: string): { state: LogbookState; entry: LogEntry } {
  const was = findEntry(state, id);
  if (was.struck) throw new LogValidationError("Cette ligne est rayée : inscrivez-en une autre.");
  const text = readText(input, now);
  const audience = readAudience(input.audience, was.audience);
  const same = was.at === text.at && was.event === text.event && was.action === text.action && was.source === text.source;
  if (same && audience === was.audience) return { state, entry: was };
  const { at, event, action, source, ...rest } = was;
  const before: LogRevision = { at, ...(event ? { event } : {}), ...(action ? { action } : {}), ...(source ? { source } : {}), revisedAt: now, revisedBy: by.by, revisedByName: by.byName };
  // Montrer une ligne à l'autre côté n'en change pas le texte : rien à garder.
  const revisions = same ? was.revisions : [...(was.revisions ?? []), before];
  if (revisions && revisions.length > LOG_LIMITS.revisions) throw new LogValidationError("Cette ligne a déjà été corrigée vingt fois : rayez-la et inscrivez-en une autre.");
  const entry: LogEntry = { ...rest, ...text, audience, ...(revisions ? { revisions } : {}) };
  return { state: put(state, entry), entry };
}

/** Raye une ligne : elle reste, barrée, avec son motif. */
export function strikeEntry(state: LogbookState, id: string, reason: string, by: LogActor, now: string): { state: LogbookState; entry: LogEntry } {
  const was = findEntry(state, id);
  if (was.struck) throw new LogValidationError("Cette ligne est déjà rayée.");
  const why = line(reason, LOG_LIMITS.reason);
  if (!why) throw new LogValidationError("Dites pourquoi cette ligne est rayée.");
  const entry: LogEntry = { ...was, struck: { at: now, by: by.by, byName: by.byName, reason: why } };
  return { state: put(state, entry), entry };
}

/** De la plus récente à la plus ancienne, à l'heure des faits. */
export const newestFirst = (a: LogEntry, b: LogEntry): number => b.at.localeCompare(a.at) || b.n - a.n;

/** Relit un état enregistré ; ce qui n'a pas la forme d'une ligne est laissé de côté. */
export function restoreLogbook(raw: unknown): LogbookState {
  const r = raw as Partial<LogbookState> | null;
  const entries = (Array.isArray(r?.entries) ? r.entries : []).filter(
    (e): e is LogEntry => !!e && typeof e.id === "string" && typeof e.incidentId === "string" && typeof e.at === "string" && typeof e.n === "number" && LOG_AUDIENCES.includes(e.audience) && (!!e.event || !!e.action),
  );
  const top = Math.max(0, ...entries.map((e) => Number(e.id.replace(/\D/g, "")) || 0));
  return { entries, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
