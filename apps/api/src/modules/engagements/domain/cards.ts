// ============================================================================
// IRIS — ce que le registre des engagements lit des fiches nommées (domaine pur)
//
// Les personnes et les véhicules sont tenus par la liste nominative et les
// parcs (module `roster`, ADR 0026 et 0032). Le registre des engagements les
// LIT pour la recherche du personnel et des moyens : voici leur forme, telle
// qu'il la reçoit. L'adaptateur qui les lui passe est vérifié par le
// compilateur : une catégorie ou un état ajouté là-bas sans l'être ici ne
// compile pas.
// ============================================================================

import type { EngagementHolderKind } from "@/modules/engagements/domain/engagements";

export type PersonCategoryName = "medical" | "paramedical" | "rescue" | "command" | "technical" | "logistics" | "forensic" | "social" | "support";
export type PersonStatusName = "available" | "deployed" | "rest" | "unavailable";
export type VehicleKindName = "light" | "truck" | "ambulance" | "medical" | "engineering" | "tanker" | "bus" | "boat" | "helicopter" | "other";
export type VehicleStatusName = "available" | "engaged" | "maintenance" | "out_of_service";

/** L'engagement en cours d'une fiche. */
export interface CardEngagementFacts {
  engagementId: string;
  incidentId: string;
  incidentLabel: string;
  mission: string;
  since: string;
  by: string;
  byName: string;
}

/** Un geste de l'historique d'une fiche. */
export interface CardEvent {
  kind: "added" | "changed" | "status" | "transferred" | "engaged" | "released";
  at: string;
  by: string;
  byName: string;
  from?: string;
  to?: string;
  fromName?: string;
  toName?: string;
  fields?: string[];
  incidentId?: string;
  incidentLabel?: string;
}

interface CardBase {
  id: string;
  holderKind: EngagementHolderKind;
  holderId: string;
  holderName: string;
  holderCity: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  engagement: CardEngagementFacts | null;
}

/** Une personne de la station (sans son historique). */
export interface PersonCard extends CardBase {
  matricule: string;
  grade: string;
  nom: string;
  category: PersonCategoryName;
  fonction: string;
  spec: string;
  skills: string[];
  phone: string;
  status: PersonStatusName;
}

/** Un véhicule de la station (sans son historique). */
export interface VehicleCard extends CardBase {
  plate: string;
  kind: VehicleKindName;
  model: string;
  status: VehicleStatusName;
}

/** Une entité de la station : de quoi la nommer et la situer. */
export interface HolderFacts {
  kind: EngagementHolderKind;
  id: string;
  name: string;
  city: string;
}

/**
 * Masque l'incident d'un engagement que le lecteur ne voit pas : la fiche dit
 * qu'elle est prise, pas où (la doctrine de visibilité, ADR 0024, vaut aussi
 * ici).
 */
export function maskEngagement<T extends { engagement: CardEngagementFacts | null }>(card: T, sees: (incidentId: string) => boolean, elsewhere: string): T {
  if (!card.engagement || sees(card.engagement.incidentId)) return card;
  return { ...card, engagement: { ...card.engagement, incidentId: "", incidentLabel: elsewhere, mission: "" } };
}
