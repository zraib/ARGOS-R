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

export type TriageColor = Schemas["TriageColor"];
export type TriageZone = Schemas["TriageZone"];
export type TriageFlow = Schemas["TriageFlow"];
export type Victim = Schemas["Victim"];

export type SupplyStatus = "ok" | "low" | "critical";
export type ShelterKind = "tentes" | "dur";
export type ShelterBuilding = "dedie" | "ecole" | "college" | "lycee" | "autre";

/** Abri d'hébergement tel que le serveur le renvoie (contrat OpenAPI). */
export type Shelter = Schemas["Shelter"];

export type Habitability = Schemas["Habitability"];
export type DamageRecord = Schemas["DamageRecord"];

export type OrsecBoard = Schemas["OrsecBoard"];

export type PlanStatus = Schemas["PlanStatus"];
export type PlanRecord = Schemas["PlanRecord"];

export type IcsStatus = Schemas["IcsStatus"];
export type IcsForm = Schemas["IcsForm"];

export type ReportStatus = Schemas["ReportStatus"];
export type Report = Schemas["Report"];

/** Une barre d'histogramme de l'analytique (contrat OpenAPI). */
export type Bar = Schemas["AnalyticsBar"];
export type Analytics = Schemas["Analytics"];

/** Catalogue complet des modules opérationnels (réponse de `GET /catalog`, contrat OpenAPI). */
export type Catalog = Schemas["Catalog"];

/** Catalogue de bootstrap (vide) avant chargement depuis l'API. */
export const EMPTY_CATALOG: Catalog = {
  equipment: [],
  movements: [],
  roster: [],
  workOrders: [],
  triageZones: [],
  triageFlow: { site: 0, evac: 0, hospital: 0 },
  victims: [],
  shelters: [],
  damage: [],
  orsec: {
    planLevel: 0,
    activatedAt: "—",
    casualties: { dead: 0, injured: 0, missing: 0, rescued: 0 },
    units: { engaged: 0, available: 0 },
    personnel: { engaged: 0, available: 0 },
    vehicles: { engaged: 0, available: 0 },
    hospitalLoad: 0,
    sheltersActive: 0,
    org: [],
    decisions: [],
    duty: [],
  },
  plans: [],
  ics: [],
  reports: [],
  analytics: {
    kpis: { avgResponse: null, evacAdmit: null, closedRate: null, util: null },
    responseTimes: null,
    incidentTrend: [],
    resourceUtil: [],
    hospitalSat: [],
    triageOutcomes: null,
  },
};
