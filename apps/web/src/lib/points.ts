// ============================================================================
// IRIS — les points d'une opération, écrits par le PC qui la conduit : synthèse
// au COIA, point de situation aux autorités civiles (ADR 0047, 0064)
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { Sitrep } from "@/lib/sitreps";

type Schemas = components["schemas"];
export type PointView = Schemas["PointView"];
export type PointsBoardView = Schemas["PointsBoardView"];
export type PointAudience = PointView["audience"];

export const POINT_AUDIENCES = ["coia", "civil"] as const satisfies readonly PointAudience[];
export const POINT_STATES = ["nominal", "strained", "overwhelmed"] as const satisfies readonly PointView["state"][];
export const POINT_LIMITS = { situation: 2000, line: 800 };

/** Dans combien de temps le prochain point, en minutes ; 0 : pas d'heure donnée. */
export const NEXT_DELAYS = [30, 60, 120, 240, 0] as const;

/** Les chiffres d'un point, dans l'ordre où un commandement les lit. */
export const FIGURES = ["dead", "injured", "contaminated", "infected", "missing", "sheltered", "military_dead", "military_injured", "military_missing", "units"] as const;
export type FigureKey = (typeof FIGURES)[number];

/** Le dernier point de chaque lecteur, pour une opération : c'est lui qui fait foi. */
export function latestPoints(board: PointsBoardView | null, incidentId: string): PointView[] {
  const of = (board?.points ?? []).filter((p) => p.incidentId === incidentId);
  return POINT_AUDIENCES.flatMap((a) => of.find((p) => p.audience === a) ?? []);
}

/** Le dernier compte rendu de chaque entité qui sert l'opération, les plus graves d'abord. */
export function latestReports(reports: readonly Sitrep[], incidentId: string): Sitrep[] {
  const seen = new Set<string>();
  const last = reports.filter((r) => {
    const key = `${r.entityKind}:${r.entityId}`;
    return !!r.incidentIds?.includes(incidentId) && !seen.has(key) && !!seen.add(key);
  });
  const rank = (r: Sitrep) => POINT_STATES.indexOf(r.state);
  return last.sort((a, b) => rank(b) - rank(a));
}
