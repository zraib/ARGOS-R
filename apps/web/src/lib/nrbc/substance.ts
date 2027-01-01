import type { components } from "@/lib/api-client/openapi";
import type { HazardKind } from "@/lib/hazard/pictograms";

// ============================================================================
// Forme d'une substance dangereuse, côté écran (lot N-5)
//
// Extrait de la page pour être partagé avec la fiche modale et la recherche :
// trois vues sur la même donnée ne doivent pas en porter trois descriptions.
//
// DEUX PROVENANCES DISTINCTES, JAMAIS FONDUES. `sheetVerified` porte sur la
// FICHE (comportement, effets, réactivité) ; `ergVerified` sur les DISTANCES.
// Une fiche juste n'implique pas des distances justes.
//
// Les formes viennent du contrat OpenAPI généré depuis l'API.
// ============================================================================

type Schemas = components["schemas"];

/** Fiche complète, telle que `GET /api/nrbc/substances/{id}` la sert. */
export type SubstanceDetail = Schemas["Substance"];

/**
 * Ce qu'un écran affiche : une entrée de la bibliothèque (la liste ne transporte
 * plus la fiche, 22 Mo de texte — seulement sa présence) ou la fiche complète.
 */
export type Substance = Schemas["SubstanceSummary"] | SubstanceDetail;

/**
 * Ce qu'un panache dit de sa substance : de quoi la nommer et ouvrir sa fiche,
 * pas la fiche. Ses distances ne se lisent qu'une fois la fiche arrivée.
 */
export type SubstanceRef = Pick<SubstanceDetail, "id" | "labels" | "ergGuide" | "ergVerified"> & { un?: string };

/** Une entrée de la bibliothèque ou une fiche, par opposition à la simple référence d'un panache. */
export function isRead(s: Substance | SubstanceRef): s is Substance {
  return "state" in s;
}

/** La fiche complète, par opposition à l'entrée de la liste, qui dit seulement si la fiche existe. */
export function isWhole(s: Substance | SubstanceRef): s is SubstanceDetail {
  return isRead(s) && !("hasSheet" in s);
}

/** Classe ADR → pictogramme réglementaire (lot N-1). */
export function pictogramFor(s: Pick<Substance, "hazardClass">): HazardKind {
  if (s.hazardClass === "7") return "radioactive";
  if (s.hazardClass === "6.2") return "biohazard";
  // 2.3, 6.1, 8, 3 : le danger dominant reste la toxicité ou la corrosion, que
  // la tête de mort porte. Le fût sert les contextes de stockage, pas la fiche.
  return "toxic";
}

/** Lettre de classement — miroir exact de `indexLetter` côté serveur. */
export function indexLetter(label: string): string {
  const c = label.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

/** Les rayons de l'index, dans l'ordre où ils sont proposés. */
export const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"] as const;
