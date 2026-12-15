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
export type MovementType = Schemas["MovementType"];
export type Movement = Schemas["Movement"];

export type Availability = Schemas["Availability"];
export type PersonRecord = Schemas["PersonRecord"];

export type WoPriority = Schemas["WoPriority"];
export type WoStatus = Schemas["WoStatus"];
export type WorkOrder = Schemas["WorkOrder"];

export type SupplyStatus = "ok" | "low" | "critical";
export type ShelterKind = "tentes" | "dur";
export type ShelterBuilding = "dedie" | "ecole" | "college" | "lycee" | "autre";

/** Abri d'hébergement tel que le serveur le renvoie (contrat OpenAPI). */
export type Shelter = Schemas["Shelter"];

export type ReportStatus = Schemas["ReportStatus"];
export type Report = Schemas["Report"];

/** Une barre d'histogramme de l'analytique (contrat OpenAPI). */
export type Bar = Schemas["AnalyticsBar"];
/** Analytique de la station (réponse de `GET /analytics`, contrat OpenAPI). */
export type Analytics = Schemas["AnalyticsView"];

/** Analytique vide : avant chargement, ou pour un compte qui ne la lit pas. */
export const EMPTY_ANALYTICS: Analytics = {
  kpis: { avgResponse: null, evacAdmit: null, closedRate: null, util: null },
  samples: { avgResponse: 0, evacAdmit: 0 },
  windowDays: 30,
  responseTimes: null,
  incidentTrend: [],
  resourceUtil: [],
  hospitalSat: [],
  triageOutcomes: null,
};

/** Catalogue complet des modules opérationnels (réponse de `GET /catalog`, contrat OpenAPI). */
export type Catalog = Schemas["Catalog"];

/** Catalogue de bootstrap (vide) avant chargement depuis l'API. */
export const EMPTY_CATALOG: Catalog = {
  equipment: [],
  movements: [],
  roster: [],
  workOrders: [],
  shelters: [],
  reports: [],
};
