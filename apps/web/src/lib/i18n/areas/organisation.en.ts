// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Les groupes de rôles, le nom court de chaque cellule, et le titre de chaque
// sous-cellule. Le nom complet d'un rôle (« PC tactique · Équipe sécurité »)
// est dans `modules.*.roles`.
// ============================================================================

import type { OrganisationDict } from "@/lib/i18n/areas/organisation.fr";

export const ORGANISATION_EN: OrganisationDict = {
  /** Les groupes de l'organigramme. */
  groups: {
    station: "Station",
    autorites: "Authorities",
    pco: "Operational CP",
    pct: "Tactical CP",
    far: "FAR CP",
    responsables: "Entity managers",
  },
  /** Sigle d'un poste de commandement, pour une pastille. */
  sigles: {
    pco: "OCP",
    pct: "TCP",
    far: "FAR CP",
  },
  /** Nom court d'une cellule, sans son poste de commandement. */
  cells: {
    pco_secretariat: "Secretariat and synthesis",
    pco_operations: "Operations cell",
    pco_logistique: "Logistics cell",
    pco_technique: "Technical cell",
    pco_communication: "Communication and information cell",
    pct_chef: "CP commander",
    pct_securite: "Security team",
    pct_operations: "Operations team",
    pct_logistique: "Logistics team",
    far_chef: "CP commander",
    far_planification: "Planning and intelligence cell",
    far_operations: "Operations and synthesis cell",
    far_logistique: "Logistics cell",
  },
  fonctions: {
    pco_secretariat_general: "General Secretariat",
    pco_coordination: "Coordination",
    pco_secours: "Rescue and Interventions",
    pco_actions_medicales: "Medical action",
    pco_ordre_public: "Public Order and Operational Support",
    pco_ravitaillement: "Supply and Infrastructure",
    pco_soutien_logistique: "Logistics support",
    pco_soutien_medical: "Medical support",
    pco_risques_naturels: "Natural hazards",
    pco_risques_technologiques: "Technological hazards",
    pco_feux_forets: "Forest fire hazards",
    pco_medias: "Communication and Media Relations",
    pct_securisation: "Site security",
    pct_secours: "Search and rescue",
    pct_medical: "Medical",
    pct_actions_sociales: "Social action",
    pct_maintien_condition: "Maintenance",
    pct_intendance: "Quartermaster support",
    pct_soutien_medical: "Medical support",
    far_plans: "Planning",
    far_renseignement: "Security and intelligence",
    far_secours: "Search and rescue",
    far_3d: "3D",
    far_2d: "2D",
    far_medical: "Medical",
    far_synthese: "Synthesis",
    far_maintien_condition: "Maintenance",
    far_subsistance: "Subsistence, Accommodation and Supply",
    far_soutien_medical: "Medical support",
  },
  fonction: "Position in the cell",
  fonction_hint: "The sub-cell this account holds: it gives the title, it does not change the rights.",
  fonction_none: "No specific position",
  deployed_hint: "This role runs one operation at a time. It sees none until it is deployed, from the incident record.",
};
