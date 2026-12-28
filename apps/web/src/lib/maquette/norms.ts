// ============================================================================
// IRIS — les repères qui dimensionnent la maquette d'un abri (ADR 0038)
//
// Sphère, édition 2018 : 3,5 m² couverts et 45 m² de terrain par personne,
// 15 litres d'eau par jour, un robinet pour 250 personnes, une latrine pour
// 20, à 50 m au plus du logement, l'eau à 500 m au plus. HCR, planification
// des sites : 2 m au moins entre deux tentes, un îlot de 16 familles
// (80 personnes), un coupe-feu de 30 m tous les 300 m.
//
// Eau et latrines viennent de `SHELTER_RULES` : la maquette et le volet
// « Situation » d'une fiche ne peuvent pas annoncer deux chiffres.
// ============================================================================

import { SHELTER_RULES } from "@/lib/entites";
import type { ShelterNeed } from "@/lib/shelter-needs";
import type { ServiceKind } from "./types";

export const SITE_NORMS = {
  coveredM2PerPerson: 3.5,
  landM2PerPerson: 45,
  waterLitresPerPersonDay: SHELTER_RULES.waterLitresPerPersonDay,
  peoplePerToilet: SHELTER_RULES.peoplePerToilet,
  peoplePerTap: 250,
  toiletMaxM: 50,
  tapMaxM: 500,
  /** Un îlot de camp : 16 familles, 80 personnes. */
  communityPeople: 80,
  communityTents: 16,
  firebreakM: 30,
  firebreakEveryM: 300,
} as const;

/** Ce que la maquette accepte de dessiner. Au-delà, elle le dit et garde les vrais chiffres. */
export const DRAW_LIMITS = { tents: 1200, beds: 7200, buildingBeds: 6000, figures: 900, tanks: 8, vehicles: 10 } as const;

/** Le service auquel se rattache un besoin coché sur la fiche. */
export const NEED_SERVICE: Record<ShelterNeed, ServiceKind> = {
  eau: "water",
  vivres: "kitchen",
  couvertures: "store",
  tentes: "store",
  medical: "medical",
  sanitaires: "toilets",
  eclairage: "lighting",
  chauffage: "store",
  vetements: "store",
  enfance: "children",
  psy: "medical",
  personnel: "reception",
};

/** Hauteur d'un niveau, de plancher à plancher. */
export const STOREY_M = 3.3;
