// ============================================================================
// IRIS — port vers les unités : à quel titre une unité reçoit un ordre, et les
// incidents dont la fiche la nomme
//
// Les missions n'ont pas besoin de connaître la fiche d'une unité : seulement
// de savoir si un ordre l'oblige, et où elle sert déjà.
// ============================================================================

export interface UnitPosts {
  /** Une unité militaire est tenue par l'ordre ; une unité civile ou de gendarmerie reçoit une demande. */
  isBound(unitId: string): boolean;
  /** Le nom de l'unité, son identifiant à défaut. */
  nameOf(unitId: string): string;
  /** La fonction qui dispose d'une unité nommée sur une fiche sans ordre : le chef du PC FAR, ou la Cellule opérations du PC opérationnel. */
  authorityOf(unitId: string): string;
  /** Les incidents en cours dont la fiche nomme l'unité. */
  namedOn(unitId: string): string[];
  /** Retire l'unité de la fiche de cet incident. */
  withdraw(unitId: string, incidentId: string): void;
}

export const UNIT_POSTS = Symbol("UNIT_POSTS");
