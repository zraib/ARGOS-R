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

import type { ShelterNeed } from "@/shared/shelter-needs";
import type { Side } from "@/shared/sides";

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

export type WoPriority = "low" | "medium" | "high" | "urgent";
export type WoStatus = "requested" | "approved" | "assigned" | "inprogress" | "done" | "verified";
export interface WorkOrder {
  id: string;
  subject: string;
  unit: string;
  assignee: string;
  priority: WoPriority;
  status: WoStatus;
  sla: string;
  created: string;
}

export const WORK_ORDERS: WorkOrder[] = [
  { id: "BT-3391", subject: "Rétablir l'accès RP2010 (déblaiement)", unit: "3e BG", assignee: "Adj. R. Rahmouni", priority: "urgent", status: "inprogress", sla: "Aujourd'hui 14:00", created: "06:15" },
  { id: "BT-3390", subject: "Installer 3 groupes électrogènes — PC Amizmiz", unit: "2e GL", assignee: "Cne. A. Kabbaj", priority: "high", status: "assigned", sla: "Aujourd'hui 12:00", created: "06:40" },
  { id: "BT-3388", subject: "Réparer motopompe MV-4448", unit: "3e BG", assignee: "Cpl. T. Bennis", priority: "medium", status: "inprogress", sla: "Aujourd'hui 16:00", created: "05:55" },
  { id: "BT-3386", subject: "Acheminer 12 tentes vers Talat N'Yaaqoub", unit: "2e GL", assignee: "Sgt. M. Lamrani", priority: "high", status: "done", sla: "Aujourd'hui 09:00", created: "J-1 21:10" },
  { id: "BT-3383", subject: "Station de potabilisation — vallée Ourika", unit: "5e BS", assignee: "Lt. F. Zeroual", priority: "urgent", status: "verified", sla: "Hier 20:00", created: "J-1 15:20" },
  { id: "BT-3380", subject: "Contrôle NRBC entrepôt Mohammedia", unit: "4e NRBC", assignee: "Cne. O. Haddadi", priority: "medium", status: "requested", sla: "Demain 10:00", created: "J-1 12:00" },
  { id: "BT-3378", subject: "Maintenance ballon d'éclairage EQ-1088", unit: "2e GL", assignee: "—", priority: "low", status: "requested", sla: "Demain", created: "J-1 10:30" },
  { id: "BT-3375", subject: "Remplacer citerne souple hors service", unit: "5e BS", assignee: "Lt. F. Zeroual", priority: "high", status: "approved", sla: "Aujourd'hui 18:00", created: "J-1 09:05" },
  { id: "BT-3372", subject: "Renfort brancardage HMC Amizmiz", unit: "7e RA", assignee: "Inf. Maj. N. Idrissi", priority: "medium", status: "inprogress", sla: "Aujourd'hui 17:00", created: "J-2 22:40" },
  { id: "BT-3369", subject: "Balisage héliport de campagne Amizmiz", unit: "1er GI", assignee: "Cne. Y. El Amrani", priority: "high", status: "verified", sla: "J-1 12:00", created: "J-2 18:15" },
];

// --- Abris ----------------------------------------------------------------
export type SupplyStatus = "ok" | "low" | "critical";
export interface Shelter {
  id: string;
  nom: string;
  ville: string;
  region?: string;
  province?: string;
  /** Tenu par les militaires ou les civils ; absent : civil. */
  side?: Side;
  /** Typologie (camp de tentes : capacité = tentes × personnes par tente). */
  kind?: "tentes" | "dur";
  building?: "dedie" | "ecole" | "college" | "lycee" | "autre";
  tents?: number;
  perTent?: number;
  capacity: number;
  occupants: number;
  staff: number;
  supplies: SupplyStatus;
  /** Besoins choisis dans la liste (ADR 0035). */
  needItems?: ShelterNeed[];
  needs: string;
  /** L'incident dont l'abri accueille les sinistrés (ADR 0036). */
  incidentId?: string;
  adults: number;
  children: number;
  elderly: number;
}

export const SHELTERS: Shelter[] = [
  { id: "AB-01", nom: "Complexe sportif Amizmiz", ville: "Amizmiz", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "autre", capacity: 800, occupants: 742, staff: 24, supplies: "low", needItems: ["eau", "couvertures"], needs: "—", incidentId: "INC-2616", adults: 410, children: 245, elderly: 87 },
  { id: "AB-02", nom: "École Talat N'Yaaqoub", ville: "Talat N'Yaaqoub", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "ecole", capacity: 450, occupants: 421, staff: 15, supplies: "critical", needItems: ["vivres", "tentes", "medical"], needs: "—", incidentId: "INC-2616", adults: 210, children: 168, elderly: 43 },
  { id: "AB-03", nom: "Centre communal Ouirgane", ville: "Ouirgane", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "autre", capacity: 300, occupants: 188, staff: 11, supplies: "ok", needItems: [], needs: "—", incidentId: "INC-2616", adults: 96, children: 71, elderly: 21 },
  { id: "AB-04", nom: "Stade municipal Tahannaout", ville: "Tahannaout", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "autre", capacity: 600, occupants: 356, staff: 18, supplies: "ok", needItems: ["eclairage"], needs: "—", adults: 190, children: 128, elderly: 38 },
  { id: "AB-05", nom: "Foyer Asni", ville: "Asni", region: "Marrakech-Safi", province: "Al Haouz", kind: "dur", building: "dedie", capacity: 250, occupants: 244, staff: 9, supplies: "low", needItems: ["eau", "chauffage"], needs: "—", incidentId: "INC-2616", adults: 121, children: 96, elderly: 27 },
  { id: "AB-06", nom: "Camp de toile Moulay Brahim", ville: "Moulay Brahim", region: "Marrakech-Safi", province: "Al Haouz", side: "military", kind: "tentes", tents: 100, perTent: 5, capacity: 500, occupants: 312, staff: 14, supplies: "ok", needItems: ["sanitaires"], needs: "—", incidentId: "INC-2616", adults: 168, children: 112, elderly: 32 },
];

// --- Rapports SITREP ------------------------------------------------------
export type ReportStatus = "draft" | "published";
export interface Report {
  id: string;
  title: string;
  incident: string;
  period: string;
  author: string;
  status: ReportStatus;
  published: string;
}

export const REPORTS: Report[] = [
  { id: "SITREP-072", title: "Situation Op. SALAMA — 07h00", incident: "INC-2616", period: "03:00 → 07:00", author: "Col. K. Benjelloun", status: "published", published: "07:05" },
  { id: "SITREP-071", title: "Situation Op. SALAMA — 03h00", incident: "INC-2616", period: "23:00 → 03:00", author: "Col. K. Benjelloun", status: "published", published: "03:10" },
  { id: "SITREP-070", title: "Bilan EVASAN nuit J-1", incident: "INC-2616", period: "J-1 20:00 → 00:00", author: "Méd. Col. A. Fassi", status: "published", published: "J-1 23:55" },
  { id: "SITREP-069", title: "Point logistique convois", incident: "INC-2616", period: "J-1 12:00 → 18:00", author: "Lt-Col. S. Amrani", status: "published", published: "J-1 18:20" },
  { id: "SITREP-073", title: "Situation Op. SALAMA — 11h00 (préparation)", incident: "INC-2616", period: "07:00 → 11:00", author: "Col. K. Benjelloun", status: "draft", published: "—" },
  { id: "SITREP-068", title: "Évaluation dommages — secteur Amizmiz", incident: "INC-2616", period: "J-1 08:00 → 20:00", author: "Cne. Y. El Amrani", status: "published", published: "J-1 20:40" },
  { id: "SITREP-067", title: "Crues Ourika — point de situation", incident: "INC-2617", period: "J-1 06:00 → 12:00", author: "Lt-Col. A. Tazi", status: "published", published: "J-1 12:30" },
  { id: "SITREP-074", title: "Synthèse abris & personnes hébergées", incident: "INC-2616", period: "07:00 →", author: "Cdt. H. Berrada", status: "draft", published: "—" },
];
