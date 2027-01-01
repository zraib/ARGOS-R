// ============================================================================
// IRIS — le briefing d'une opération (ADR 0091)
//
// Six parties, toujours les mêmes : la situation, ce qui a été fait, ce qui
// s'annonce, les objectifs, le concept d'opération, ce qui reste à faire. Le
// poste les propose, calculées sur les données ; un officier les relit, les
// reprend et ARRÊTE le briefing : il porte alors un numéro, une heure et un nom.
//
// Un briefing signé ne se réécrit pas : le suivant le remplace, ou on le
// retire avec un motif. Chaque côté signe le sien. Il peut en donner une
// version à l'autre côté : même numéro, et le texte qu'il choisit d'y mettre.
//
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

export const BRIEFING_PARTS = ["situation", "taken", "ahead", "aims", "concept", "next"] as const;
export type BriefingPart = (typeof BRIEFING_PARTS)[number];
export type BriefingParts = Record<BriefingPart, string>;
export type BriefingSide = "military" | "civil";

export const BRIEFING_LIMITS = { part: 6_000, reason: 200, briefings: 20_000 } as const;

export interface BriefingActor {
  by: string;
  byName: string;
  byRole: string;
}

/** Ce que l'autre côté en lit, et qui le lui a donné. */
export interface BriefingGift extends BriefingActor {
  at: string;
  parts: BriefingParts;
}

export interface BriefingWithdrawal {
  at: string;
  by: string;
  byName: string;
  reason: string;
}

export interface Briefing extends BriefingActor {
  id: string;
  /** Son numéro dans l'opération, de son côté. */
  n: number;
  incidentId: string;
  side: BriefingSide;
  /** Heure de la signature (ISO 8601). */
  at: string;
  parts: BriefingParts;
  given?: BriefingGift;
  withdrawn?: BriefingWithdrawal;
  seeded?: boolean;
}

export interface BriefingsState {
  briefings: Briefing[];
  seq: number;
}

export class BriefingValidationError extends Error {}
export class BriefingNotFoundError extends Error {}

export function emptyBriefings(): BriefingsState {
  return { briefings: [], seq: 0 };
}

function readParts(input: Partial<Record<BriefingPart, string>>): BriefingParts {
  const parts = Object.fromEntries(BRIEFING_PARTS.map((k) => [k, (input[k] ?? "").trim().slice(0, BRIEFING_LIMITS.part)])) as BriefingParts;
  if (!parts.situation) throw new BriefingValidationError("Un briefing dit au moins la situation.");
  return parts;
}

export function findBriefing(state: BriefingsState, id: string): Briefing {
  const found = state.briefings.find((b) => b.id === id);
  if (!found) throw new BriefingNotFoundError(`Briefing introuvable : ${id}`);
  return found;
}

const put = (state: BriefingsState, briefing: Briefing): BriefingsState => ({ ...state, briefings: state.briefings.map((b) => (b.id === briefing.id ? briefing : b)) });

/** Signe un briefing : le suivant de son côté. */
export function fixBriefing(state: BriefingsState, incidentId: string, input: Partial<BriefingParts>, side: BriefingSide, by: BriefingActor, now: string): { state: BriefingsState; briefing: Briefing } {
  if (state.briefings.length >= BRIEFING_LIMITS.briefings) throw new BriefingValidationError("Le registre des briefings est plein : prévenez l'administration.");
  const seq = state.seq + 1;
  const n = 1 + Math.max(0, ...state.briefings.filter((b) => b.incidentId === incidentId && b.side === side).map((b) => b.n));
  const briefing: Briefing = { id: `BRF-${seq}`, n, incidentId, side, at: now, parts: readParts(input), ...by };
  return { state: { briefings: [...state.briefings, briefing], seq }, briefing };
}

/** Donne une version à l'autre côté ; la redonner remplace ce qu'il lisait. */
export function giveBriefing(state: BriefingsState, id: string, input: Partial<BriefingParts>, by: BriefingActor, now: string): { state: BriefingsState; briefing: Briefing } {
  const was = findBriefing(state, id);
  if (was.withdrawn) throw new BriefingValidationError("Ce briefing est retiré : signez-en un autre.");
  const briefing: Briefing = { ...was, given: { at: now, parts: readParts(input), ...by } };
  return { state: put(state, briefing), briefing };
}

/** Retire un briefing : il reste au registre, avec son motif, et ne fait plus foi. */
export function withdrawBriefing(state: BriefingsState, id: string, reason: string, by: BriefingActor, now: string): { state: BriefingsState; briefing: Briefing } {
  const was = findBriefing(state, id);
  if (was.withdrawn) throw new BriefingValidationError("Ce briefing est déjà retiré.");
  const why = reason.trim().slice(0, BRIEFING_LIMITS.reason);
  if (!why) throw new BriefingValidationError("Dites pourquoi ce briefing est retiré.");
  const briefing: Briefing = { ...was, withdrawn: { at: now, by: by.by, byName: by.byName, reason: why } };
  return { state: put(state, briefing), briefing };
}

/** Du plus récent au plus ancien. */
export const latestFirst = (a: Briefing, b: Briefing): number => b.at.localeCompare(a.at) || b.n - a.n;

/** Relit un état enregistré ; ce qui n'a pas la forme d'un briefing est laissé de côté. */
export function restoreBriefings(raw: unknown): BriefingsState {
  const r = raw as Partial<BriefingsState> | null;
  const briefings = (Array.isArray(r?.briefings) ? r.briefings : []).filter(
    (b): b is Briefing => !!b && typeof b.id === "string" && typeof b.incidentId === "string" && typeof b.at === "string" && typeof b.n === "number" && typeof b.parts?.situation === "string",
  );
  const top = Math.max(0, ...briefings.map((b) => Number(b.id.replace(/\D/g, "")) || 0));
  return { briefings, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
