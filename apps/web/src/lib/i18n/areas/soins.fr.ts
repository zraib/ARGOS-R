// ============================================================================
// IRIS — Hospinet et Morgues : fiches des établissements et des sites (ADR 0032)
//
// Le personnel nominatif, les véhicules, les engagements en cours et les
// gestes de gestion (modifier, effacer) d'un établissement de santé ou d'un
// site mortuaire. Les textes de la liste nominative elle-même sont dans
// `capacite.roster`, ceux des engagements partagés dans `registres`.
// ============================================================================

export const SOINS_FR = {
  title: "Hospinet",
  record_tabs: "Volets de la fiche",
  record_actions: "Gestes sur la fiche",
  tab_staff: "Personnel",
  tab_vehicles: "Véhicules",
  tab_engagements: "Engagements",
  tab_bodies: "Corps",
  edit: "Modifier",
  // --- effectif nominatif ---
  staff_title: "Effectif nominatif",
  k_doctors: "Médecins",
  k_paramedical: "Paramédicaux",
  k_forensic: "Médecine légale",
  k_others: "Autres",
  k_free: "Libres",
  k_engaged: "Sur incident",
  k_away: "Absents",
  partial: "La liste nominative est partielle ({n} inscrits sur {declared} déclarés) : les équipes ne comptent que les inscrits.",
  // --- équipes formables ---
  teams_title: "Équipes formables maintenant",
  teams_hint: "Avec les personnes libres de la liste nominative (disponibles, sans engagement).",
  team_surgical: "Équipes chirurgicales",
  team_surgical_rule: "1 chirurgien, 1 anesthésiste, 1 infirmier de bloc",
  team_projectable: "Équipes médicales projetables",
  team_projectable_rule: "1 médecin, 1 infirmier, 1 véhicule sanitaire",
  team_dvi: "Équipes d'identification",
  team_dvi_rule: "1 médecin légiste, 1 technicien ou agent d'identification",
  limit: "Maillon limitant : {what}",
  limit_surgeon: "un chirurgien",
  limit_anesthesia: "un anesthésiste",
  limit_bloc: "un infirmier de bloc",
  limit_doctor: "un médecin",
  limit_nurse: "un infirmier",
  limit_vehicle: "un véhicule sanitaire",
  limit_legiste: "un médecin légiste",
  limit_technician: "un technicien d'identification",
  teams_shared: "Les deux comptes puisent dans les mêmes personnes : projeter une équipe réduit d'autant ce qui reste au bloc.",
  teams_empty: "Personne n'est inscrit : inscrivez le personnel pour savoir quelles équipes l'établissement peut former.",
  // --- véhicules ---
  fleet_title: "Véhicules inscrits",
  k_vehicles: "Véhicules",
  k_sanitary: "Sanitaires",
  k_down: "Immobilisés",
  declared_title: "Flotte déclarée sur la fiche",
  declared_amb: "Ambulances",
  declared_heli: "Hélicoptères",
  // --- engagements en cours ---
  eng_title: "Engagements en cours",
  eng_hint: "Personnes et véhicules de {name} engagés sur un incident. La libération les rend à l'établissement.",
  eng_hint_site: "Personnes et véhicules de {name} engagés sur un incident. La libération les rend au site.",
  eng_empty: "Aucune personne ni aucun véhicule de cette entité n'est engagé sur un incident.",
  eng_denied: "Le registre des engagements n'est pas lisible depuis ce compte. Les fiches de personnel montrent chacune leur engagement.",
  eng_error: "Lecture impossible : le serveur ne répond pas.",
  eng_loading: "Lecture du registre des engagements…",
  col_resource: "Ressource",
  col_incident: "Incident",
  col_mission: "Mission",
  col_since: "Depuis",
  eng_caption: "Engagements en cours de {name}",
  release: "Libérer",
  release_label: "Libérer {label}",
  release_selection: "Libérer la sélection",
  by: "par {name}",
  // --- modifier un établissement ---
  edit_hospital: "Modifier les chiffres de l'établissement",
  edit_hospital_hint: "Lits armés et occupés, réanimation, effectif et flotte déclarés. Le nom, la catégorie et l'adresse relèvent du référentiel national.",
  g_beds: "Hospitalisation",
  g_icu: "Réanimation",
  g_means: "Effectif et flotte",
  err_beds: "L'établissement compte au moins un lit armé.",
  saved_hospital: "Chiffres enregistrés : {name}.",
  // --- modifier un site mortuaire ---
  edit_morgue: "Modifier le site mortuaire",
  f_site_name: "Nom du site",
  full_note: "« Plein » se constate quand tous les emplacements sont pris : il ne se déclare pas.",
  err_name: "Le nom compte au moins deux caractères.",
  saved_morgue: "Site enregistré : {name}.",
  // --- Ma responsabilité ---
  my_staff: "Personnel nominatif",
  my_vehicles: "Véhicules",
};

export type SoinsDict = typeof SOINS_FR;
