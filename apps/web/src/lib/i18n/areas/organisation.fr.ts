// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Les groupes de rôles, le nom court de chaque cellule, et le titre de chaque
// sous-cellule. Le nom complet d'un rôle (« PC tactique · Équipe sécurité »)
// est dans `modules.*.roles`.
// ============================================================================

export const ORGANISATION_FR = {
  /** Les groupes de l'organigramme. */
  groups: {
    station: "Station",
    autorites: "Autorités",
    pco: "PC opérationnel",
    pct: "PC tactique",
    far: "PC FAR",
    responsables: "Responsables d'entité",
  },
  /** Sigle d'un poste de commandement, pour une pastille. */
  sigles: {
    pco: "PCO",
    pct: "PCT",
    far: "PC FAR",
  },
  /** Nom court d'une cellule, sans son poste de commandement. */
  cells: {
    pco_secretariat: "Secrétariat et synthèse",
    pco_operations: "Cellule opérations",
    pco_logistique: "Cellule logistique",
    pco_technique: "Cellule technique",
    pco_communication: "Cellule communication et information",
    pct_chef: "Chef PC",
    pct_securite: "Équipe sécurité",
    pct_operations: "Équipe opérations",
    pct_logistique: "Équipe logistique",
    far_chef: "Chef PC",
    far_planification: "Cellule planification et renseignement",
    far_operations: "Cellule opérations et synthèse",
    far_logistique: "Cellule logistique",
  },
  fonctions: {
    pco_secretariat_general: "Secrétariat Général",
    pco_coordination: "Coordination",
    pco_secours: "Secours et Interventions",
    pco_actions_medicales: "Actions médicales",
    pco_ordre_public: "Ordre Public et Appui Opérationnel",
    pco_ravitaillement: "Ravitaillement et Infrastructures",
    pco_soutien_logistique: "Soutien logistique",
    pco_soutien_medical: "Soutien médical",
    pco_risques_naturels: "Risques naturels",
    pco_risques_technologiques: "Risques technologiques",
    pco_feux_forets: "Risques de feux de forêts",
    pco_medias: "Communication et Relations Médias",
    pct_securisation: "Sécurisation",
    pct_secours: "Secours et sauvetage",
    pct_medical: "Médical",
    pct_actions_sociales: "Actions sociales",
    pct_maintien_condition: "Maintien en condition",
    pct_intendance: "Soutien intendance",
    pct_soutien_medical: "Soutien médical",
    far_plans: "Planification",
    far_renseignement: "Sécurité et renseignement",
    far_secours: "Secours et sauvetage",
    far_3d: "3D",
    far_2d: "2D",
    far_medical: "Médical",
    far_synthese: "Synthèse",
    far_maintien_condition: "Maintien en condition",
    far_subsistance: "Subsistance, Hébergement et Ravitaillement",
    far_soutien_medical: "Soutien médical",
  },
  fonction: "Fonction dans la cellule",
  fonction_hint: "La sous-cellule que tient ce compte : elle donne son titre, elle ne change pas ses droits.",
  fonction_none: "Sans fonction précise",
  deployed_hint: "Ce rôle conduit une opération à la fois. Il n'en voit aucune tant qu'il n'est pas déployé, depuis la fiche de l'incident.",
};

export type OrganisationDict = typeof ORGANISATION_FR;
