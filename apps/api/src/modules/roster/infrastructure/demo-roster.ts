// ============================================================================
// IRIS — personnes et véhicules de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Cinq versions, semées une fois chacune :
//   1. les unités (ADR 0026) : les quatorze personnes de l'ancien catalogue,
//      rattachées à leur unité, et quinze véhicules ;
//   2. les hôpitaux, abris et sites mortuaires (ADR 0032) : médecins et
//      paramédicaux, équipes d'abri, légistes ; ambulances, véhicules
//      médicalisés, bus d'évacuation, camion frigorifique ;
//   3. les corps (OPSnet par corps) : quelques policiers de la DGSN,
//      gendarmes et sapeurs de la Protection Civile, avec leurs véhicules,
//      pour que chaque corps ait des visages et des moyens nommés ;
//   4. l'hôpital de campagne et la morgue mobile déployés après le séisme :
//      leurs responsables tiennent une équipe et des véhicules ;
//   5. les véhicules des trois unités en réserve de la région Sud et du dépôt
//      civil d'Al Haouz : de quoi faire partir un convoi (ADR 0094).
// Une station qui a reçu la première reçoit la seconde à la montée de
// version, sans perdre ce qu'un opérateur a inscrit : une fiche dont le
// matricule ou l'immatriculation est déjà pris n'est pas semée.
//
// Les personnes et véhicules marqués « en mission » au séisme d'Al Haouz
// (INC-2616) le sont à l'heure de l'incident ; le registre des engagements
// en inscrit l'engagement au démarrage (voir `engagements`).
//
// Chaque fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce
// qui en reste, et garde celles des opérateurs. Les téléphones sont des
// postes internes à quatre chiffres : aucun numéro personnel.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import type {
  HolderKind,
  Member,
  MemberStatus,
  PersonCategory,
  RosterEvent,
  RosterState,
  Vehicle,
  VehicleKind,
  VehicleStatus,
} from "@/modules/roster/domain/roster";

/** Version du jeu semé par ce fichier. */
export const ROSTER_DEMO_VERSION = 5;

interface Person {
  by: string;
  byName: string;
}

const LOGISTIQUE: Person = { by: "demo-logistique", byName: DEMO_PEOPLE.farLogistique };
const MAGASIN: Person = { by: "demo-magasin", byName: "Adj. K. Ouali" };
const PARCS: Record<string, Person> = {
  U1: { by: "demo-parc-u1", byName: "Cne. R. Chraibi" },
  U2: { by: "demo-parc-u2", byName: "Lt. O. Fikri" },
  U4: { by: "demo-parc-u4", byName: "Cne. A. Kabbaj" },
  U5: { by: "demo-parc-u5", byName: "Lt. F. Zeroual" },
};
const DIRECTIONS: Record<HolderKind, Person> = {
  unit: LOGISTIQUE,
  hospital: { by: "demo-direction-hopital", byName: "Méd. Col. S. Moutaouakil" },
  field_hospital: LOGISTIQUE,
  shelter: { by: "demo-entraide", byName: "M. A. Benjelloun" },
  morgue: { by: "demo-medecine-legale", byName: "Pr. L. Tazi" },
};

type DemoMember = [
  holder: `${HolderKind}:${string}`,
  matricule: string,
  grade: string,
  nom: string,
  category: PersonCategory,
  fonction: string,
  spec: string,
  status: MemberStatus,
  skills?: string[],
  phone?: string,
];

/** Version 1 : les unités. */
const MEMBERS_V1: DemoMember[] = [
  ["unit:U1", "MLE-20481", "Cne.", "Y. El Amrani", "command", "Chef de section", "SAR urbain", "deployed", ["USAR", "Encadrement"], "4101"],
  ["unit:U1", "MLE-20517", "Lt.", "K. Bouazza", "technical", "Opérateur radio", "Transmissions", "available", ["PR4G", "Anglais"], "4102"],
  ["unit:U2", "MLE-20560", "Adj.", "R. Rahmouni", "rescue", "Sapeur sauveteur", "Déblaiement", "deployed", ["Étaiement", "PSE2"]],
  ["unit:U2", "MLE-20604", "Sgt.", "H. Sebti", "technical", "Conducteur d'engin", "Génie", "deployed", ["Permis engins", "Pelle hydraulique"]],
  ["unit:U3", "MLE-20638", "Méd. Cdt.", "S. Ouazzani", "medical", "Médecin d'unité", "Médecine d'urgence", "deployed", ["Médecine de catastrophe", "Triage START"], "4301"],
  ["unit:U3", "MLE-20671", "Inf. Maj.", "N. Idrissi", "paramedical", "Infirmier chef", "Réanimation", "available", ["Triage START", "Anglais"]],
  ["unit:U4", "MLE-20702", "Cne.", "A. Kabbaj", "logistics", "Officier logistique", "Ravitaillement", "available", ["Encadrement", "Gestion de stock"], "4401"],
  ["unit:U4", "MLE-20744", "Sgt.", "M. Lamrani", "logistics", "Conducteur PL", "Transport", "deployed", ["Permis PL", "Permis C+E"]],
  ["unit:U5", "MLE-20789", "Lt.", "F. Zeroual", "command", "Chef d'équipe", "Soutien", "rest", ["Encadrement"]],
  ["unit:U5", "MLE-20810", "Cpl.", "T. Bennis", "technical", "Électromécanicien", "Maintenance", "available", ["Groupes électrogènes", "Habilitation électrique"]],
  ["unit:U6", "MLE-20853", "Cne.", "O. Haddadi", "technical", "Officier NRBC", "Décontamination", "unavailable", ["NRBC", "Encadrement"]],
  ["unit:U6", "MLE-20897", "Adj.", "L. Mounir", "technical", "Spécialiste détection", "NRBC", "available", ["NRBC", "Détection chimique"]],
  ["unit:U1", "MLE-20921", "Sgt.", "D. El Amrani", "rescue", "Maître-chien", "Cynotechnie", "deployed", ["Recherche en décombres"]],
  ["unit:U2", "MLE-20958", "1re Cl.", "B. Sebti", "rescue", "Sapeur", "Sauvetage", "rest", ["PSE1"]],
];

/** Version 2 : les hôpitaux, abris et sites mortuaires, et quelques renforts d'unités. */
const MEMBERS_V2: DemoMember[] = [
  // --- Hôpital Militaire Avicenne (Marrakech) ---
  ["hospital:H4", "HMA-10211", "Méd. Col.", "K. Berrada", "medical", "Chef du service des urgences", "Médecine d'urgence", "deployed", ["Médecine de catastrophe", "Triage START", "Anglais"], "5101"],
  ["hospital:H4", "HMA-10234", "Méd. Cdt.", "I. Lahlou", "medical", "Anesthésiste-réanimateur", "Anesthésie-réanimation", "available", ["Réanimation", "ATLS"], "5102"],
  ["hospital:H4", "HMA-10248", "Méd. Cne.", "Y. Naciri", "medical", "Chirurgien orthopédiste", "Chirurgie orthopédique", "available", ["Damage control", "Chirurgie de guerre"]],
  ["hospital:H4", "HMA-10255", "Méd. Cne.", "S. Filali", "medical", "Chirurgien viscéral", "Chirurgie générale", "rest", ["Damage control"]],
  ["hospital:H4", "HMA-10302", "Inf. Maj.", "A. Chakir", "paramedical", "Infirmier anesthésiste", "Anesthésie", "available", ["Réanimation", "PHTLS"]],
  ["hospital:H4", "HMA-10318", "Inf.", "H. Ouardi", "paramedical", "Infirmière de bloc", "Bloc opératoire", "available", ["Instrumentation"]],
  ["hospital:H4", "HMA-10327", "Inf.", "M. Kettani", "paramedical", "Infirmier urgentiste", "Urgences", "deployed", ["Triage START", "PHTLS"]],
  ["hospital:H4", "HMA-10341", "Tech.", "R. Amrani", "paramedical", "Technicien de radiologie", "Imagerie", "available", ["Échographie"]],
  ["hospital:H4", "HMA-10356", "Tech.", "N. Sqalli", "paramedical", "Technicien de laboratoire", "Biologie", "available", ["Transfusion"]],
  ["hospital:H4", "HMA-10372", "Sgt.", "B. Alaoui", "paramedical", "Ambulancier", "Transport sanitaire", "deployed", ["Permis ambulance", "PSE2"]],
  // --- CHU Mohammed VI — Hôpital Arrazi (Marrakech) ---
  ["hospital:HC072", "CHU-31207", "Pr.", "N. El Fassi", "medical", "Chef du pôle urgences", "Médecine d'urgence", "available", ["Médecine de catastrophe", "Anglais", "Encadrement"], "6101"],
  ["hospital:HC072", "CHU-31215", "Dr.", "O. Benkirane", "medical", "Neurochirurgien", "Neurochirurgie", "available", ["Traumatologie crânienne"]],
  ["hospital:HC072", "CHU-31226", "Dr.", "L. Skalli", "medical", "Pédiatre", "Pédiatrie", "available", ["Réanimation pédiatrique"]],
  ["hospital:HC072", "CHU-31238", "Dr.", "Z. Alami", "medical", "Psychiatre", "Psychiatrie", "available", ["Soutien psychologique", "Débriefing"]],
  ["hospital:HC072", "CHU-31244", "Inf.", "F. Tahiri", "paramedical", "Infirmière de réanimation", "Réanimation", "rest", ["Réanimation", "Ventilation"]],
  ["hospital:HC072", "CHU-31253", "S.-F.", "K. Mernissi", "paramedical", "Sage-femme", "Obstétrique", "available", ["Accouchement inopiné"]],
  ["hospital:HC072", "CHU-31261", "Tech.", "Y. Raji", "paramedical", "Technicien biomédical", "Maintenance biomédicale", "available", ["Respirateurs"]],
  // --- Hôpital Mohammed V (Tahannaout) ---
  ["hospital:HC076", "CHP-40117", "Dr.", "A. Ouhammou", "medical", "Médecin urgentiste", "Médecine d'urgence", "deployed", ["Triage START", "Amazigh"], "7101"],
  ["hospital:HC076", "CHP-40123", "Dr.", "S. Aït Taleb", "medical", "Médecin généraliste", "Médecine générale", "available", ["Amazigh"]],
  ["hospital:HC076", "CHP-40136", "Inf.", "M. Id Brahim", "paramedical", "Infirmier polyvalent", "Soins infirmiers", "available", ["Amazigh", "Triage START"]],
  ["hospital:HC076", "CHP-40142", "Amb.", "H. Bouskri", "paramedical", "Ambulancier", "Transport sanitaire", "available", ["Permis ambulance", "Conduite en montagne"]],
  // --- Hôpital Militaire d'Instruction Mohammed V (Rabat) ---
  ["hospital:H1", "HMI-00412", "Méd. Col.", "R. Belkhayat", "medical", "Chef du service de réanimation", "Anesthésie-réanimation", "available", ["Réanimation", "Médecine de catastrophe"], "3101"],
  ["hospital:H1", "HMI-00428", "Méd. Cdt.", "T. Ziani", "medical", "Chirurgien vasculaire", "Chirurgie vasculaire", "available", ["Damage control"]],
  ["hospital:H1", "HMI-00437", "Inf. Maj.", "S. Bennani", "paramedical", "Infirmier chef de bloc", "Bloc opératoire", "unavailable", ["Instrumentation", "Encadrement"]],
  // --- Abris ---
  ["shelter:AB-01", "EN-50101", "", "A. Ait Lahcen", "command", "Chef de camp", "Gestion d'abri", "deployed", ["Encadrement", "Amazigh"], "8101"],
  ["shelter:AB-01", "EN-50112", "", "F. Ouchen", "support", "Agent d'accueil et d'enregistrement", "Accueil", "available", ["Recensement", "Amazigh"]],
  ["shelter:AB-01", "EN-50118", "", "K. Rami", "social", "Assistante sociale", "Action sociale", "available", ["Protection de l'enfance"]],
  ["shelter:AB-01", "EN-50125", "Inf.", "Y. Hamdi", "paramedical", "Infirmier d'abri", "Soins infirmiers", "available", ["PSE2"]],
  ["shelter:AB-02", "EN-50203", "", "M. Boutaleb", "command", "Chef d'abri", "Gestion d'abri", "deployed", ["Encadrement"], "8201"],
  ["shelter:AB-02", "EN-50211", "", "S. El Ghazi", "logistics", "Gestionnaire des vivres", "Ravitaillement", "available", ["Gestion de stock", "Hygiène alimentaire"]],
  ["shelter:AB-02", "EN-50217", "", "R. Nait Ali", "support", "Agent de sécurité", "Sécurité", "available", ["Premiers secours"]],
  ["shelter:AB-03", "EN-50308", "", "H. Ziyani", "command", "Chef d'abri", "Gestion d'abri", "available", ["Encadrement", "Amazigh"], "8301"],
  ["shelter:AB-03", "EN-50314", "", "L. Amghar", "social", "Psychologue", "Soutien psychologique", "available", ["Débriefing", "Protection de l'enfance"]],
  ["shelter:AB-04", "EN-50402", "", "N. Ennaji", "command", "Chef d'abri", "Gestion d'abri", "available", ["Encadrement"], "8401"],
  ["shelter:AB-04", "EN-50411", "", "O. Talbi", "technical", "Agent technique", "Électricité et éclairage", "available", ["Groupes électrogènes"]],
  ["shelter:AB-05", "EN-50506", "", "B. Agoumi", "command", "Chef d'abri", "Gestion d'abri", "rest", ["Encadrement"], "8501"],
  ["shelter:AB-06", "EN-50603", "", "J. Oubella", "command", "Chef de camp", "Gestion d'abri", "available", ["Encadrement", "Campement"], "8601"],
  ["shelter:AB-06", "EN-50612", "", "I. Hajji", "logistics", "Responsable sanitaires", "Eau, hygiène et assainissement", "available", ["Potabilisation"]],
  // --- Sites mortuaires ---
  ["morgue:M2", "ML-70201", "Pr.", "L. Tazi", "forensic", "Médecin légiste", "Médecine légale", "deployed", ["Identification DVI", "Odontologie"], "9201"],
  ["morgue:M2", "ML-70214", "Tech.", "A. Moussaoui", "forensic", "Technicien d'identification", "Identification", "available", ["Empreintes digitales", "Prélèvements ADN"]],
  ["morgue:M3", "ML-70305", "Dr.", "S. Lamrini", "forensic", "Médecin légiste", "Médecine légale", "deployed", ["Identification DVI"], "9301"],
  ["morgue:M3", "ML-70312", "", "H. Ait Ouaarab", "forensic", "Agent mortuaire", "Chambre mortuaire", "available", ["Chaîne du froid", "Amazigh"]],
  ["morgue:M3", "ML-70318", "", "Z. Bakkali", "social", "Accompagnante des familles", "Accueil des familles", "available", ["Soutien psychologique", "Amazigh"]],
  ["morgue:M5", "ML-70504", "Dr.", "M. Chraibi", "forensic", "Médecin légiste", "Médecine légale", "available", ["Identification DVI", "Anthropologie"]],
  // --- Renforts d'unités ---
  ["unit:U1", "MLE-21004", "Sgt.", "A. Rhazi", "rescue", "Sauveteur déblayeur", "SAR urbain", "available", ["USAR", "Étaiement", "Cordiste"]],
  ["unit:U1", "MLE-21011", "Cpl.", "S. Mansouri", "rescue", "Secouriste", "Secourisme", "available", ["PSE2", "Triage START"]],
  ["unit:U2", "MLE-21027", "Lt.", "M. Guessous", "technical", "Officier génie", "Génie", "available", ["Étaiement", "Évaluation de bâtiments", "Encadrement"]],
  ["unit:U3", "MLE-21036", "Inf.", "K. Saidi", "paramedical", "Infirmier de l'avant", "Urgences", "available", ["PHTLS", "Triage START"]],
  ["unit:U4", "MLE-21048", "Sgt.", "R. Kadiri", "logistics", "Conducteur PL", "Transport", "available", ["Permis PL", "Conduite en montagne"]],
  ["unit:U5", "MLE-21052", "Cpl.", "Y. Tounsi", "logistics", "Opérateur de potabilisation", "Eau", "available", ["Potabilisation"]],
];

/** Version 3 : la DGSN, la Gendarmerie Royale et la Protection Civile. */
const MEMBERS_V3: DemoMember[] = [
  ["unit:U13", "DGSN-30112", "Off. pol.", "Y. Bennani", "command", "Chef de section", "Maintien de l'ordre", "available", ["Commandement", "Transmissions"], "4112"],
  ["unit:U13", "DGSN-30127", "Gard. pr.", "S. El Idrissi", "rescue", "Secouriste de police", "Secourisme", "available", ["PSE1", "Gestion de foule"]],
  ["unit:U14", "DGSN-30245", "Insp.", "N. Lahrichi", "command", "Chef de groupe", "Intervention", "available", ["Commandement", "Négociation"]],
  ["unit:U14", "DGSN-30251", "Gard.", "A. Ouazzani", "paramedical", "Infirmier de police", "Urgences", "rest", ["PHTLS"]],
  ["unit:U10", "GR-40118", "Adj.-chef", "M. Zemmouri", "command", "Commandant de brigade", "Gendarmerie", "available", ["Commandement", "Police judiciaire"]],
  ["unit:U12", "GR-40233", "Mdl.", "H. Amrani", "rescue", "Secouriste de montagne", "Secours en montagne", "available", ["Cordiste", "Secours en montagne"]],
  ["unit:U7", "PC-50401", "Sgt.", "K. Bouzid", "rescue", "Sapeur-pompier", "Incendie", "available", ["Feux urbains", "ARI"]],
  ["unit:U11", "PC-50522", "Cpl.", "F. Naciri", "rescue", "Plongeur sauveteur", "Sauvetage aquatique", "available", ["Plongée", "Secourisme"]],
];

/** Version 4 : l'hôpital de campagne d'Amizmiz et la morgue mobile de Talat N'Yaaqoub. */
const MEMBERS_V4: DemoMember[] = [
  ["field_hospital:FH-1", "HMC-60101", "Méd. Cne.", "A. Bouhlal", "medical", "Médecin-chef adjoint", "Médecine d'urgence", "available", ["Médecine de catastrophe", "Triage START"], "7101"],
  ["field_hospital:FH-1", "HMC-60108", "Méd. Cne.", "S. Tahiri", "medical", "Chirurgien de l'avant", "Chirurgie générale", "available", ["Damage control"]],
  ["field_hospital:FH-1", "HMC-60115", "Méd. Lt.", "N. Berrada", "medical", "Anesthésiste-réanimateur", "Anesthésie-réanimation", "available", ["Réanimation"]],
  ["field_hospital:FH-1", "HMC-60122", "Inf. Maj.", "H. Lazrak", "paramedical", "Infirmier chef", "Urgences", "available", ["Triage START", "PHTLS"], "7104"],
  ["field_hospital:FH-1", "HMC-60129", "Inf.", "O. Sabir", "paramedical", "Infirmier de bloc", "Bloc opératoire", "rest", ["Instrumentation"]],
  ["field_hospital:FH-1", "HMC-60136", "Sgt.", "Y. Kabil", "logistics", "Chef de camp", "Tentes, eau, énergie", "available", ["Groupes électrogènes", "Potabilisation"], "7108"],
  ["morgue:MM1", "MMF-80101", "Méd. Cne.", "I. Rachidi", "forensic", "Médecin légiste", "Médecine légale", "available", ["Identification DVI"], "9801"],
  ["morgue:MM1", "MMF-80107", "Adj.", "K. Mouline", "forensic", "Technicien de prélèvement", "Prélèvements", "available", ["Prélèvements ADN", "Empreintes digitales"]],
  ["morgue:MM1", "MMF-80112", "Cpl.", "A. Rifai", "logistics", "Conducteur frigoriste", "Chaîne du froid", "available", ["Permis C+E", "Chaîne du froid"]],
];

type DemoVehicle = [holder: `${HolderKind}:${string}`, plate: string, kind: VehicleKind, model: string, status: VehicleStatus, note?: string];

const VEHICLES_V1: DemoVehicle[] = [
  ["unit:U1", "21-0147", "light", "Tout-terrain léger 4x4", "engaged"],
  ["unit:U1", "21-0152", "truck", "Camion de transport de troupes 6x6", "available"],
  ["unit:U1", "21-0166", "other", "Fourgon cynotechnique", "engaged"],
  ["unit:U2", "21-0233", "engineering", "Pelle hydraulique sur chenilles", "engaged"],
  ["unit:U2", "21-0241", "engineering", "Chargeuse-pelleteuse", "maintenance", "Vérin de godet à remplacer"],
  ["unit:U2", "21-0258", "truck", "Camion benne 6x6", "engaged"],
  ["unit:U3", "21-0310", "ambulance", "Ambulance tout-terrain", "engaged"],
  ["unit:U3", "21-0318", "ambulance", "Ambulance tout-terrain", "available"],
  ["unit:U4", "21-0402", "truck", "Porte-conteneurs", "engaged"],
  ["unit:U4", "21-0415", "tanker", "Citerne à eau 10 000 L", "engaged"],
  ["unit:U4", "21-0427", "truck", "Camion moyen tonnage", "out_of_service", "Boîte de vitesses hors d'usage"],
  ["unit:U5", "21-0506", "tanker", "Citerne à eau 6 000 L", "available"],
  ["unit:U5", "21-0511", "light", "Tout-terrain léger 4x4", "available"],
  ["unit:U6", "21-0603", "other", "Véhicule de détection NRBC", "available"],
  ["unit:U6", "21-0619", "other", "Unité de décontamination", "maintenance"],
];

const VEHICLES_V2: DemoVehicle[] = [
  ["hospital:H4", "SAN-4401", "ambulance", "Ambulance de réanimation (type C)", "engaged"],
  ["hospital:H4", "SAN-4402", "ambulance", "Ambulance de secours (type B)", "available"],
  ["hospital:H4", "SAN-4410", "medical", "Véhicule médicalisé d'urgence", "available"],
  ["hospital:HC072", "SAN-7201", "ambulance", "Ambulance de réanimation (type C)", "available"],
  ["hospital:HC072", "SAN-7202", "ambulance", "Ambulance de réanimation (type C)", "maintenance", "Révision des 50 000 km"],
  ["hospital:HC072", "SAN-7290", "helicopter", "Hélicoptère sanitaire EC145", "available"],
  ["hospital:HC076", "SAN-7601", "ambulance", "Ambulance tout-terrain 4x4", "engaged"],
  ["hospital:HC076", "SAN-7602", "ambulance", "Ambulance de secours (type B)", "available"],
  ["hospital:H1", "SAN-1101", "medical", "Véhicule médicalisé d'urgence", "available"],
  ["shelter:AB-01", "EN-0101", "bus", "Autocar d'évacuation 49 places", "available"],
  ["shelter:AB-02", "EN-0201", "light", "Utilitaire de ravitaillement", "engaged"],
  ["shelter:AB-06", "EN-0601", "tanker", "Citerne à eau potable 5 000 L", "available"],
  ["morgue:M3", "ML-0301", "truck", "Camion frigorifique 12 emplacements", "engaged"],
  ["morgue:M2", "ML-0201", "other", "Fourgon mortuaire", "available"],
  ["unit:U3", "21-0322", "medical", "Poste médical avancé mobile", "available"],
  ["unit:U2", "21-0266", "engineering", "Grue mobile 30 t", "available"],
];

const VEHICLES_V3: DemoVehicle[] = [
  ["unit:U13", "DGSN-1120", "bus", "Car de transport de section", "available"],
  ["unit:U13", "DGSN-1131", "light", "Véhicule de commandement", "available"],
  ["unit:U14", "DGSN-2140", "light", "Tout-terrain d'intervention", "available"],
  ["unit:U10", "GR-1008", "light", "Patrouilleur tout-terrain", "available"],
  ["unit:U12", "GR-1203", "other", "Véhicule de secours en montagne", "available"],
  ["unit:U7", "PC-0701", "other", "Fourgon pompe-tonne", "available"],
  ["unit:U7", "PC-0702", "ambulance", "Ambulance de secours", "available"],
  ["unit:U8", "PC-0801", "other", "Cellule de décontamination NRBC", "available"],
  ["unit:U11", "PC-1101", "boat", "Embarcation de sauvetage sur remorque", "available"],
];

const VEHICLES_V4: DemoVehicle[] = [
  ["field_hospital:FH-1", "HMC-0101", "ambulance", "Ambulance tout-terrain", "available"],
  ["field_hospital:FH-1", "HMC-0104", "medical", "Module de réanimation mobile", "available"],
  ["field_hospital:FH-1", "HMC-0109", "truck", "Porteur de groupe électrogène 150 kVA", "available"],
  ["morgue:MM1", "MMF-0101", "truck", "Remorque frigorifique 20 emplacements", "available"],
  ["morgue:MM1", "MMF-0103", "light", "Tout-terrain de liaison", "maintenance", "Freins à reprendre"],
];

/** Version 5 : de quoi faire partir un convoi depuis Marrakech, Benguerir et Tahannaout. */
const VEHICLES_V5: DemoVehicle[] = [
  ["unit:U16", "21-1601", "ambulance", "Ambulance tout-terrain", "available"],
  ["unit:U16", "21-1602", "ambulance", "Ambulance tout-terrain", "available"],
  ["unit:U16", "21-1603", "ambulance", "Ambulance de réanimation (type C)", "available"],
  ["unit:U16", "21-1610", "medical", "Poste médical avancé mobile", "available"],
  ["unit:U17", "21-1701", "truck", "Camion de transport 6x6", "available"],
  ["unit:U17", "21-1702", "truck", "Camion de transport 6x6", "available"],
  ["unit:U17", "21-1703", "truck", "Camion de transport 6x6", "available"],
  ["unit:U17", "21-1704", "truck", "Camion de transport 6x6", "maintenance", "Embrayage à remplacer"],
  ["unit:U17", "21-1720", "tanker", "Citerne à eau 10 000 L", "available"],
  ["unit:U18", "21-1801", "engineering", "Bulldozer sur porte-engins", "available"],
  ["unit:U18", "21-1802", "truck", "Camion benne 6x6", "available"],
  ["unit:U15", "FA-1501", "truck", "Camion de ravitaillement", "available"],
  ["unit:U15", "FA-1502", "bus", "Autocar de 40 places", "available"],
];

const holderOf = (h: `${HolderKind}:${string}`): { holderKind: HolderKind; holderId: string } => {
  const [kind, ...rest] = h.split(":");
  return { holderKind: kind as HolderKind, holderId: rest.join(":") };
};

/** L'heure de l'engagement de démonstration : le séisme d'Al Haouz, jamais dans le futur. */
export function demoEngagedAt(now: Date): string {
  const quake = Date.parse(SEED_INCIDENTS.find((i) => i.id === "INC-2616")?.createdAt ?? "");
  return new Date(Number.isFinite(quake) && quake < now.getTime() ? quake : now.getTime() - 6 * 3_600_000).toISOString();
}

const event = (kind: RosterEvent["kind"], at: string, who: Person, extra: Partial<RosterEvent> = {}): RosterEvent => ({
  kind,
  at,
  by: who.by,
  byName: who.byName,
  ...extra,
});

const key = (v: string) => v.toLocaleLowerCase("fr");

/** Les fiches d'une version, ajoutées à `state` sans écraser un matricule ou une immatriculation déjà pris. */
function sow(state: RosterState, members: readonly DemoMember[], vehicles: readonly DemoVehicle[], now: Date, offsetDays: number): RosterState {
  const DAY = 86_400_000;
  // Inscrites il y a `offsetDays` jours, une minute d'écart entre deux fiches.
  const enrolled = (i: number) => new Date(now.getTime() - offsetDays * DAY + i * 60_000).toISOString();
  const engagedAt = demoEngagedAt(now);
  const taken = new Set(state.members.map((m) => key(m.matricule)));
  const plates = new Set(state.vehicles.map((v) => key(v.plate)));
  let memberSeq = state.memberSeq;
  let vehicleSeq = state.vehicleSeq;

  const outMembers: Member[] = [];
  members.forEach(([holder, matricule, grade, nom, category, fonction, spec, status, skills, phone], i) => {
    if (taken.has(key(matricule))) return;
    const { holderKind, holderId } = holderOf(holder);
    const who = DIRECTIONS[holderKind];
    const at = enrolled(i);
    const history = [event("added", at, who)];
    // Une personne déployée l'a été à l'heure du séisme ; les autres disponibilités datent de l'inscription.
    if (status === "deployed") history.push(event("status", engagedAt, who, { from: "available", to: "deployed" }));
    memberSeq += 1;
    outMembers.push({
      id: `PE-${memberSeq}`,
      holderKind,
      holderId,
      matricule,
      grade,
      nom,
      category,
      fonction,
      spec,
      skills: skills ?? [],
      phone: phone ?? "",
      status,
      note: "",
      createdAt: at,
      updatedAt: history[history.length - 1].at,
      history,
      engagement: null,
      seeded: true,
    });
  });

  const outVehicles: Vehicle[] = [];
  vehicles.forEach(([holder, plate, kind, model, status, note], i) => {
    if (plates.has(key(plate))) return;
    const { holderKind, holderId } = holderOf(holder);
    const who = holderKind === "unit" ? PARCS[holderId] ?? MAGASIN : DIRECTIONS[holderKind];
    const at = enrolled(members.length + i);
    const history = [event("added", at, who)];
    if (status === "engaged") history.push(event("status", engagedAt, who, { from: "available", to: "engaged" }));
    vehicleSeq += 1;
    outVehicles.push({
      id: `VH-${vehicleSeq}`,
      holderKind,
      holderId,
      plate,
      kind,
      model,
      status,
      note: note ?? "",
      createdAt: at,
      updatedAt: history[history.length - 1].at,
      history,
      engagement: null,
      seeded: true,
    });
  });

  return { ...state, members: [...state.members, ...outMembers], vehicles: [...state.vehicles, ...outVehicles], memberSeq, vehicleSeq };
}

/** L'état de démonstration complet, daté par rapport à `now` (rien dans le futur). */
export function demoRosterState(now: Date): RosterState {
  return topUpDemo({ members: [], vehicles: [], memberSeq: 0, vehicleSeq: 0, demoVersion: 0 }, now);
}

/** Sème les versions de démonstration que l'état n'a pas encore reçues. */
export function topUpDemo(state: RosterState, now: Date): RosterState {
  let out = state;
  if (out.demoVersion < 1) out = { ...sow(out, MEMBERS_V1, VEHICLES_V1, now, 21), demoVersion: 1 };
  if (out.demoVersion < 2) out = { ...sow(out, MEMBERS_V2, VEHICLES_V2, now, 14), demoVersion: 2 };
  if (out.demoVersion < 3) out = { ...sow(out, MEMBERS_V3, VEHICLES_V3, now, 7), demoVersion: 3 };
  if (out.demoVersion < 4) out = { ...sow(out, MEMBERS_V4, VEHICLES_V4, now, 0.2), demoVersion: 4 };
  if (out.demoVersion < 5) out = { ...sow(out, [], VEHICLES_V5, now, 2), demoVersion: 5 };
  return out;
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
