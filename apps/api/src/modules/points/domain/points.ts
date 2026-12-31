// ============================================================================
// IRIS — les points d'une opération, écrits par le PC qui la conduit (ADR 0047)
//
// Les responsables rendent compte au PC tactique et au PC FAR. Le PC FAR en tire
// deux écrits, et chacun a son lecteur :
//
//   synthèse            pour le COIA, avec les besoins et les moyens engagés ;
//   point de situation  pour les autorités civiles, sans nommer un moyen
//                       militaire qu'on ne leur a pas partagé.
//
// Tant qu'aucun PC FAR ne conduit l'opération, le PC opérationnel les écrit : le
// COIA y lit de quoi décider, et les civils relisent ce qu'ils lui ont dit
// (ADR 0064).
//
// Publié, un point est numéroté et figé, avec les chiffres de l'heure.
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

export const POINT_AUDIENCES = ["coia", "civil"] as const;
export type PointAudience = (typeof POINT_AUDIENCES)[number];

export const POINT_STATES = ["nominal", "strained", "overwhelmed"] as const;
export type PointState = (typeof POINT_STATES)[number];

/** Le PC qui conduit l'opération, et qui en écrit les points. */
export type PointDesk = "far" | "pco";

export const POINT_LIMITS = { situation: 2000, line: 800, items: 5000 } as const;

export interface SituationPoint {
  id: string;
  number: number;
  incidentId: string;
  audience: PointAudience;
  /** Où en est l'opération, en un mot : maîtrisée, tendue, débordée. */
  state: PointState;
  situation: string;
  /** Ce qui est en cours. */
  actions?: string;
  /** Au COIA, ce qui manque ; aux autorités civiles, ce qu'on attend d'elles. */
  asks?: string;
  /** Heure du prochain point (ISO 8601). */
  nextAt?: string;
  /** Les chiffres d'IRIS à cette heure-là. */
  figures: Record<string, number>;
  /** Écrit par le PC opérationnel, aucun PC FAR ne conduisant l'opération. */
  desk?: "pco";
  by: string;
  byName: string;
  byRole: string;
  /** ISO 8601. */
  at: string;
  seeded?: boolean;
}

export interface PointsState {
  items: SituationPoint[];
  seq: number;
}

export interface PointInput {
  incidentId: string;
  audience: string;
  state: string;
  situation: string;
  actions?: string;
  asks?: string;
  nextAt?: string;
}

export interface PointAuthor {
  by: string;
  byName: string;
  byRole: string;
}

export class PointValidationError extends Error {}

const text = (value: string | undefined, max: number): string | undefined => value?.trim().slice(0, max) || undefined;

export function emptyPointsState(): PointsState {
  return { items: [], seq: 0 };
}

/** Publie un point. Rien ne se corrige ensuite : le suivant dit ce qui a changé. */
export function publishPoint(state: PointsState, input: PointInput, desk: PointDesk, author: PointAuthor, figures: Record<string, number>, now: string): { state: PointsState; point: SituationPoint } {
  if (!POINT_AUDIENCES.includes(input.audience as PointAudience)) throw new PointValidationError("Dites à qui ce point s'adresse : au COIA ou aux autorités civiles.");
  if (!POINT_STATES.includes(input.state as PointState)) throw new PointValidationError("Dites où en est l'opération.");
  const situation = text(input.situation, POINT_LIMITS.situation);
  if (!situation) throw new PointValidationError("Décrivez la situation.");
  if (input.nextAt && !(Date.parse(input.nextAt) > Date.parse(now))) throw new PointValidationError("Le prochain point est dans le futur.");
  const actions = text(input.actions, POINT_LIMITS.line);
  const asks = text(input.asks, POINT_LIMITS.line);
  const number = state.seq + 1;
  const point: SituationPoint = {
    id: `PS-${String(number).padStart(4, "0")}`,
    number,
    incidentId: input.incidentId,
    audience: input.audience as PointAudience,
    state: input.state as PointState,
    situation,
    ...(actions ? { actions } : {}),
    ...(asks ? { asks } : {}),
    ...(input.nextAt ? { nextAt: new Date(input.nextAt).toISOString() } : {}),
    figures,
    ...(desk === "pco" ? { desk } : {}),
    ...author,
    at: now,
  };
  return { state: { items: [point, ...state.items].slice(0, POINT_LIMITS.items), seq: number }, point };
}

/** Les autorités civiles lisent ce point : il leur est destiné, ou leur PC l'a écrit. */
export function readByCivils(point: Pick<SituationPoint, "audience" | "desk">): boolean {
  return point.audience === "civil" || point.desk === "pco";
}

/** Relit un état enregistré ; ce qui n'a pas la forme d'un point est laissé de côté. */
export function restorePointsState(raw: unknown): PointsState {
  const r = raw as Partial<PointsState> | null;
  const items = (Array.isArray(r?.items) ? r.items : []).filter(
    (p): p is SituationPoint => !!p && typeof p.id === "string" && typeof p.incidentId === "string" && typeof p.situation === "string" && POINT_AUDIENCES.includes(p.audience),
  );
  const top = Math.max(0, ...items.map((p) => p.number || 0));
  return { items, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
