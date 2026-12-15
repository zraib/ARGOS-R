// ============================================================================
// IRIS — liste nominative et parc de véhicules de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : les
// quatorze personnes qu'affichait l'ancien catalogue (désormais rattachées à
// leur unité) et quinze véhicules répartis dans les six unités de
// démonstration. Les personnes et véhicules engagés au séisme d'Al Haouz
// (INC-2616) portent le changement de disponibilité à l'heure de l'incident.
//
// Chaque fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce
// qui en reste, et garde celles des opérateurs.
// ============================================================================

import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import type {
  Member,
  MemberStatus,
  RosterEvent,
  RosterState,
  Vehicle,
  VehicleKind,
  VehicleStatus,
} from "@/modules/roster/domain/roster";

interface Person {
  by: string;
  byName: string;
}

const CELLULE_VERTE: Person = { by: "demo-cellule-verte", byName: "Cdt. H. Alaoui" };
const MAGASIN: Person = { by: "demo-magasin", byName: "Adj. K. Ouali" };
const PARCS: Record<string, Person> = {
  U1: { by: "demo-parc-u1", byName: "Cne. R. Chraibi" },
  U2: { by: "demo-parc-u2", byName: "Lt. O. Fikri" },
  U4: { by: "demo-parc-u4", byName: "Cne. A. Kabbaj" },
  U5: { by: "demo-parc-u5", byName: "Lt. F. Zeroual" },
};

type DemoMember = [unitId: string, matricule: string, grade: string, nom: string, fonction: string, spec: string, status: MemberStatus];

const MEMBERS: DemoMember[] = [
  ["U1", "MLE-20481", "Cne.", "Y. El Amrani", "Chef de section", "SAR urbain", "deployed"],
  ["U1", "MLE-20517", "Lt.", "K. Bouazza", "Opérateur radio", "Transmissions", "available"],
  ["U2", "MLE-20560", "Adj.", "R. Rahmouni", "Sapeur sauveteur", "Déblaiement", "deployed"],
  ["U2", "MLE-20604", "Sgt.", "H. Sebti", "Conducteur d'engin", "Génie", "deployed"],
  ["U3", "MLE-20638", "Méd. Cdt.", "S. Ouazzani", "Médecin d'unité", "Médecine d'urgence", "deployed"],
  ["U3", "MLE-20671", "Inf. Maj.", "N. Idrissi", "Infirmier chef", "Réanimation", "available"],
  ["U4", "MLE-20702", "Cne.", "A. Kabbaj", "Officier logistique", "Ravitaillement", "available"],
  ["U4", "MLE-20744", "Sgt.", "M. Lamrani", "Conducteur PL", "Transport", "deployed"],
  ["U5", "MLE-20789", "Lt.", "F. Zeroual", "Chef d'équipe", "Soutien", "rest"],
  ["U5", "MLE-20810", "Cpl.", "T. Bennis", "Électromécanicien", "Maintenance", "available"],
  ["U6", "MLE-20853", "Cne.", "O. Haddadi", "Officier NRBC", "Décontamination", "unavailable"],
  ["U6", "MLE-20897", "Adj.", "L. Mounir", "Spécialiste détection", "NRBC", "available"],
  ["U1", "MLE-20921", "Sgt.", "D. El Amrani", "Maître-chien", "Cynotechnie", "deployed"],
  ["U2", "MLE-20958", "1re Cl.", "B. Sebti", "Sapeur", "Sauvetage", "rest"],
];

type DemoVehicle = [unitId: string, plate: string, kind: VehicleKind, model: string, status: VehicleStatus, note?: string];

const VEHICLES: DemoVehicle[] = [
  ["U1", "21-0147", "light", "Tout-terrain léger 4x4", "engaged"],
  ["U1", "21-0152", "truck", "Camion de transport de troupes 6x6", "available"],
  ["U1", "21-0166", "other", "Fourgon cynotechnique", "engaged"],
  ["U2", "21-0233", "engineering", "Pelle hydraulique sur chenilles", "engaged"],
  ["U2", "21-0241", "engineering", "Chargeuse-pelleteuse", "maintenance", "Vérin de godet à remplacer"],
  ["U2", "21-0258", "truck", "Camion benne 6x6", "engaged"],
  ["U3", "21-0310", "ambulance", "Ambulance tout-terrain", "engaged"],
  ["U3", "21-0318", "ambulance", "Ambulance tout-terrain", "available"],
  ["U4", "21-0402", "truck", "Porte-conteneurs", "engaged"],
  ["U4", "21-0415", "tanker", "Citerne à eau 10 000 L", "engaged"],
  ["U4", "21-0427", "truck", "Camion moyen tonnage", "out_of_service", "Boîte de vitesses hors d'usage"],
  ["U5", "21-0506", "tanker", "Citerne à eau 6 000 L", "available"],
  ["U5", "21-0511", "light", "Tout-terrain léger 4x4", "available"],
  ["U6", "21-0603", "other", "Véhicule de détection NRBC", "available"],
  ["U6", "21-0619", "other", "Unité de décontamination", "maintenance"],
];

/** L'état de démonstration, daté par rapport à `now` (rien dans le futur). */
export function demoRosterState(now: Date): RosterState {
  const DAY = 86_400_000;
  // Inscrites il y a trois semaines, une minute d'écart entre deux fiches.
  const enrolled = (i: number) => new Date(now.getTime() - 21 * DAY + i * 60_000).toISOString();
  const quake = Date.parse(SEED_INCIDENTS.find((i) => i.id === "INC-2616")?.createdAt ?? "");
  const engagedAt = new Date(Number.isFinite(quake) && quake < now.getTime() ? quake : now.getTime() - 6 * 3_600_000).toISOString();
  const event = (kind: RosterEvent["kind"], at: string, who: Person, extra: Partial<RosterEvent> = {}): RosterEvent => ({
    kind,
    at,
    by: who.by,
    byName: who.byName,
    ...extra,
  });

  const members: Member[] = MEMBERS.map(([unitId, matricule, grade, nom, fonction, spec, status], i) => {
    const at = enrolled(i);
    const history = [event("added", at, CELLULE_VERTE)];
    // Une personne déployée l'a été à l'heure du séisme ; les autres disponibilités datent de l'inscription.
    if (status === "deployed") history.push(event("status", engagedAt, CELLULE_VERTE, { from: "available", to: "deployed" }));
    return {
      id: `PE-${i + 1}`,
      unitId,
      matricule,
      grade,
      nom,
      fonction,
      spec,
      status,
      note: "",
      createdAt: at,
      updatedAt: history[history.length - 1].at,
      history,
      seeded: true,
    };
  });

  const vehicles: Vehicle[] = VEHICLES.map(([unitId, plate, kind, model, status, note], i) => {
    const who = PARCS[unitId] ?? MAGASIN;
    const at = enrolled(MEMBERS.length + i);
    const history = [event("added", at, who)];
    if (status === "engaged") history.push(event("status", engagedAt, who, { from: "available", to: "engaged" }));
    return {
      id: `VH-${i + 1}`,
      unitId,
      plate,
      kind,
      model,
      status,
      note: note ?? "",
      createdAt: at,
      updatedAt: history[history.length - 1].at,
      history,
      seeded: true,
    };
  });

  return { members, vehicles, memberSeq: members.length, vehicleSeq: vehicles.length };
}

/** L'état sans les fiches de démonstration (`SEED_DEMO_DATA=off`). */
export function withoutDemo(state: RosterState): { state: RosterState; removed: { members: number; vehicles: number } } {
  const members = state.members.filter((m) => m.seeded !== true);
  const vehicles = state.vehicles.filter((v) => v.seeded !== true);
  return {
    state: { ...state, members, vehicles },
    removed: { members: state.members.length - members.length, vehicles: state.vehicles.length - vehicles.length },
  };
}

