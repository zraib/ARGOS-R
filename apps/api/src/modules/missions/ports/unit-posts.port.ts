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
  /** Un compte en service tient l'unité et répond à ses ordres dans IRIS. */
  answers(unitId: string): boolean;
  /** Le nom de l'unité, son identifiant à défaut. */
  nameOf(unitId: string): string;
  /**
   * La fonction qui dispose d'une unité que cette fiche nomme sans ordre : la
   * Cellule opérations du PC opérationnel pour une unité civile ; pour une unité
   * militaire, le chef du PC FAR s'il conduit l'incident, sinon la Place d'Armes.
   */
  authorityOf(unitId: string, incidentId: string): string;
  /** Les incidents en cours dont la fiche nomme l'unité. */
  namedOn(unitId: string): string[];
  /** Retire l'unité de la fiche de cet incident. */
  withdraw(unitId: string, incidentId: string): void;
}

export const UNIT_POSTS = Symbol("UNIT_POSTS");
