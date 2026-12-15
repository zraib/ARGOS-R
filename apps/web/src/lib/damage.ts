// ============================================================================
// ARGOS — relevé des dommages : types du contrat et lectures pures de l'écran
//
// Les fiches viennent de `/damage` (ADR 0019) ; ce fichier ne fait que les
// compter, les filtrer et les ordonner pour l'écran, sans état.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];
/** Le relevé tel que `/damage` le sert. */
export type DamageBoardView = Schemas["DamageBoardView"];
export type DamageAssessment = Schemas["DamageAssessmentView"];
export type DamageEvaluation = Schemas["DamageEvaluation"];
export type Habitability = Schemas["Habitability"];
export type DamageGrade = Schemas["DamageGrade"];

export const GRADES: readonly DamageGrade[] = [1, 2, 3, 4, 5];
/** Du plus grave au moins grave : l'ordre dans lequel un commandement lit. */
export const HAB_ORDER: readonly Habitability[] = ["no", "restricted", "ok"];

/** Les chiffres d'en-tête. */
export interface DamageSummary {
  total: number;
  uninhabitable: number;
  restricted: number;
  /** Lieux distincts (casse et espaces ignorés). */
  zones: number;
}

export function summarise(list: readonly DamageAssessment[]): DamageSummary {
  return {
    total: list.length,
    uninhabitable: list.filter((d) => d.habitability === "no").length,
    restricted: list.filter((d) => d.habitability === "restricted").length,
    zones: new Set(list.map((d) => d.zone.trim().toLowerCase())).size,
  };
}

/**
 * Les fiches qui répondent au filtre d'habitabilité et à la recherche (sur la
 * référence, le bâtiment, le lieu, l'évaluateur et la note).
 */
export function filterAssessments(
  list: readonly DamageAssessment[],
  habitability: Habitability | "all",
  query: string,
): DamageAssessment[] {
  const q = query.trim().toLowerCase();
  return list.filter(
    (d) =>
      (habitability === "all" || d.habitability === habitability) &&
      (!q || `${d.id} ${d.building} ${d.zone} ${d.assessorName} ${d.note}`.toLowerCase().includes(q)),
  );
}

/** Nombre de fiches par grade, du grade 1 au grade 5. */
export function countByGrade(list: readonly DamageAssessment[]): number[] {
  return GRADES.map((g) => list.filter((d) => d.grade === g).length);
}

/** Un grade 5 (destruction) est forcément inhabitable : la même règle que le serveur. */
export function habitabilityAllowed(grade: DamageGrade, habitability: Habitability): boolean {
  return grade !== 5 || habitability === "no";
}

/** Gravité d'une évaluation : le grade d'abord, l'habitabilité ensuite. */
function severity(e: { grade: number; habitability: Habitability }): number {
  return e.grade * 10 + (2 - HAB_ORDER.indexOf(e.habitability));
}

/** Sens de la dernière réévaluation : aggravée, améliorée, ou constat inchangé. */
export function trendOf(d: DamageAssessment): "worse" | "better" | "same" | null {
  const prev = d.history.at(-1);
  if (!prev) return null;
  const now = severity(d);
  const before = severity(prev);
  if (now > before) return "worse";
  if (now < before) return "better";
  return "same";
}
