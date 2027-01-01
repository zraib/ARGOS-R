// ============================================================================
// ARGOS — types des modules opérationnels (MASTER_PLAN §6)
// Les DONNÉES viennent désormais de l'API (`GET /catalog`, chargées dans le
// store). Ce fichier ne conserve que les TYPES et un catalogue vide de bootstrap
// (aucune donnée métier locale).
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

// Les formes servies par `GET /catalog` viennent du contrat OpenAPI : plus de
// recopie à la main, le compilateur signale tout écart avec le serveur.
type Schemas = components["schemas"];

export type EquipCondition = Schemas["EquipCondition"];
/** Article du parc d'équipement d'une unité (contrat OpenAPI). */
export type EquipItem = Schemas["EquipItem"];

export type ShelterKind = "tentes" | "dur" | "hybride";
export type ShelterBuilding = "dedie" | "ecole" | "college" | "lycee" | "autre";

/** Abri d'hébergement tel que le serveur le renvoie (contrat OpenAPI). */
export type Shelter = Schemas["Shelter"];

/** Le retour d'expérience (réponse de `GET /analytics`, contrat OpenAPI). */
export type Analytics = Schemas["AnalyticsView"];

/** Catalogue complet des modules opérationnels (réponse de `GET /catalog`, contrat OpenAPI). */
export type Catalog = Schemas["Catalog"];

/** Catalogue de bootstrap (vide) avant chargement depuis l'API. */
export const EMPTY_CATALOG: Catalog = {
  equipment: [],
  shelters: [],
};
