// ============================================================================
// ARGOS — données simulées des modules opérationnels
// Basées sur le MASTER_PLAN §6. Même rôle que lib/data/seed.ts : source unique
// lue par les écrans des modules, à remplacer plus tard par le client API.
//
// Tout ce fichier est de la DÉMONSTRATION : servi par `GET /catalog` et semé
// dans le domaine seulement avec SEED_DEMO_DATA=on (voir common/demo-data.ts).
// Les rapports désignent les incidents que le jeu sème
// (INC-2616 séisme d'Al Haouz, INC-2617 crues de l'Ourika).
// ============================================================================

import type { Shelter } from "@/modules/domain/domain.types";

export type EquipCondition = "ok" | "repair" | "oos";
/** Article du parc d'équipement d'une unité. */
export interface EquipItem {
  id: string;
  desig: string;
  cat: string;
  /** Libellé court de l'unité détentrice (affichage). */
  unit: string;
  /**
   * Unité détentrice — identifiant du référentiel (U1…U6). C'est LUI qui porte
   * le cantonnement ABAC du parc ; `unit` reste un libellé d'affichage.
   */
  unitId: string;
  stock: number;
  threshold: number;
  cond: EquipCondition;
  /**
   * Ligne semée par le code (référentiel ou démonstration) et jamais modifiée
   * depuis — voir `Incident.seeded`. Le premier changement d'un opérateur la
   * retire : la ligne est alors la sienne, et une montée de version du seed
   * ne la remplace plus.
   */
  seeded?: boolean;
}

export const EQUIPMENT: EquipItem[] = [
  { id: "EQ-1012", desig: "Groupe électrogène 20 kVA", cat: "Énergie", unit: "1er GI", unitId: "U1", stock: 14, threshold: 6, cond: "ok" },
  { id: "EQ-1027", desig: "Station de pompage mobile", cat: "Hydraulique", unit: "3e BG", unitId: "U2", stock: 5, threshold: 8, cond: "ok" },
  { id: "EQ-1031", desig: "Tente modulaire 12 places", cat: "Campement", unit: "2e GL", unitId: "U4", stock: 46, threshold: 20, cond: "ok" },
  { id: "EQ-1044", desig: "Kit de déblaiement hydraulique", cat: "Sauvetage", unit: "3e BG", unitId: "U2", stock: 3, threshold: 5, cond: "repair" },
  { id: "EQ-1058", desig: "Radio tactique PR4G", cat: "Transmissions", unit: "1er GI", unitId: "U1", stock: 62, threshold: 30, cond: "ok" },
  { id: "EQ-1063", desig: "Station de potabilisation", cat: "Eau", unit: "5e BS", unitId: "U5", stock: 4, threshold: 4, cond: "ok" },
  { id: "EQ-1071", desig: "Lot de brancards pliants", cat: "Médical", unit: "7e RA", unitId: "U3", stock: 28, threshold: 15, cond: "ok" },
  { id: "EQ-1088", desig: "Ballon d'éclairage 2 kW", cat: "Énergie", unit: "2e GL", unitId: "U4", stock: 2, threshold: 6, cond: "repair" },
  { id: "EQ-1094", desig: "Motopompe thermique", cat: "Hydraulique", unit: "3e BG", unitId: "U2", stock: 9, threshold: 5, cond: "ok" },
  { id: "EQ-1102", desig: "Détecteur multigaz NRBC", cat: "NRBC", unit: "4e NRBC", unitId: "U6", stock: 7, threshold: 4, cond: "ok" },
  { id: "EQ-1119", desig: "Citerne souple 5 000 L", cat: "Eau", unit: "5e BS", unitId: "U5", stock: 1, threshold: 3, cond: "oos" },
  { id: "EQ-1126", desig: "Groupe froid mortuaire", cat: "Logistique", unit: "2e GL", unitId: "U4", stock: 2, threshold: 2, cond: "ok" },
];

// --- Abris ----------------------------------------------------------------
export type SupplyStatus = "ok" | "low" | "critical";
export const SHELTERS: Shelter[] = [
  { id: "AB-01", nom: "Complexe sportif Amizmiz", ville: "Amizmiz", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "autre", capacity: 800, occupants: 742, staff: 24, supplies: "low", needItems: ["eau", "couvertures"], needs: "—", incidentId: "INC-2616", adults: 410, children: 245, elderly: 87 },
  { id: "AB-02", nom: "École Talat N'Yaaqoub", ville: "Talat N'Yaaqoub", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "ecole", capacity: 450, occupants: 421, staff: 15, supplies: "critical", needItems: ["vivres", "tentes", "medical"], needs: "—", incidentId: "INC-2616", adults: 210, children: 168, elderly: 43 },
  { id: "AB-03", nom: "Centre communal Ouirgane", ville: "Ouirgane", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "autre", capacity: 300, occupants: 188, staff: 11, supplies: "ok", needItems: [], needs: "—", incidentId: "INC-2616", adults: 96, children: 71, elderly: 21 },
  { id: "AB-04", nom: "Stade municipal Tahannaout", ville: "Tahannaout", region: "Marrakech-Safi", province: "Al Haouz", kind: "hybride", building: "autre", hardCapacity: 360, tents: 40, perTent: 6, capacity: 600, occupants: 356, staff: 18, supplies: "ok", needItems: ["eclairage"], needs: "—", adults: 190, children: 128, elderly: 38 },
  { id: "AB-05", nom: "Foyer Asni", ville: "Asni", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "dedie", capacity: 250, occupants: 244, staff: 9, supplies: "low", needItems: ["eau", "chauffage"], needs: "—", incidentId: "INC-2616", adults: 121, children: 96, elderly: 27 },
  { id: "AB-06", nom: "Camp de toile Moulay Brahim", ville: "Moulay Brahim", region: "Marrakech-Safi", province: "Al Haouz", side: "military", kind: "tentes", tents: 100, perTent: 5, capacity: 500, occupants: 312, staff: 14, supplies: "ok", needItems: ["sanitaires"], needs: "—", incidentId: "INC-2616", adults: 168, children: 112, elderly: 32 },
];
