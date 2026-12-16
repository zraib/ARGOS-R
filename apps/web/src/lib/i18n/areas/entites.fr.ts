// ============================================================================
// IRIS — Opsnet et Abris : fiches des unités et des abris (ADR 0032)
//
// Typographie : une espace insécable (U+00A0) précède « : », « % » et « ; ».
// ============================================================================

export const ENTITES_FR = {
  title: "Opsnet",

  // --- listes ---
  views: "Vues",
  tab_overview: "Vue d'ensemble",
  tab_units: "Unités",
  tab_shelters: "Abris",
  layout: "Présentation de la liste",
  layout_cards: "Cartes",
  layout_table: "Tableau",
  units_caption: "Unités de la station",
  shelters_caption: "Abris de la station",
  col_unit: "Unité",
  col_shelter: "Abri",
  col_city: "Ville",
  col_cmdt: "Commandant",
  col_eff: "Effectif",
  col_readiness: "Préparation",
  col_posture: "Posture",
  col_occupancy: "Occupation",
  col_supplies: "Ravitaillement",
  col_staffing: "Encadrement",
  open_record: "Ouvrir la fiche de {nom}",

  // --- fiche ---
  back_units: "Retour aux unités",
  back_shelters: "Retour aux abris",
  edit: "Modifier",
  record_tabs: "Volets de la fiche",
  tab_staff: "Personnel",
  tab_vehicles: "Véhicules",
  tab_equipment: "Équipement",
  tab_engagements: "Engagements",
  named: "Effectif nommé",
  named_line: "{n} nommés sur {d} déclarés",
  named_unknown: "Liste nominative non lisible",
  missing_unit: "Cette unité n'existe plus, ou elle n'est pas lisible depuis ce compte.",
  missing_shelter: "Cet abri n'existe plus, ou il n'est pas lisible depuis ce compte.",
  contact: "Titulaire et contact",

  // --- équipement d'une unité ---
  park_caption: "Équipement de l'unité",
  park_hint: "Lecture seule : les entrées, sorties, transferts et corrections se saisissent dans Moyens et équipement.",
  park_open: "Ouvrir Moyens et équipement",
  park_summary: "{n} articles · {low} sous le seuil · {repair} à réparer · {oos} hors service",
  park_denied: "Le parc de cette unité n'est pas lisible depuis ce compte.",

  // --- engagements d'une entité ---
  eng_caption: "Engagements en cours",
  eng_empty: "Aucune ressource de cette entité n'est engagée sur un incident.",
  eng_partial: "Personnes et véhicules seulement : le registre complet, matériel compris, n'est pas lisible depuis ce compte.",
  eng_outside: "{n} hors de votre périmètre : visibles sur la fiche de la ressource, ils se libèrent depuis le centre qui suit l'incident.",
  eng_summary: "{n} ressources engagées sur {i} incidents",
  eng_summary_one: "{n} ressources engagées sur 1 incident",
  eng_relief: "{n} à relever (plus de {h} h)",
  eng_total: "{n} ressources engagées",
  eng_people: "{n} personnes",
  eng_vehicles: "{n} véhicules",
  eng_stock: "{n} lots de matériel",
  eng_col_resource: "Ressource",
  eng_col_incident: "Incident",
  eng_col_mission: "Mission",
  eng_col_since: "Depuis",
  eng_qty: "{n} unités",
  eng_release_one: "Libérer {label}",
  eng_release: "Libérer",
  eng_closed: "Incident clos",

  // --- modifier une unité ---
  edit_unit: "Modifier l'unité",
  edit_unit_hint: "Le nom et la ville se fixent à la création. Ici, ce qui change en opération : commandement, effectif, posture, préparation, capacités.",
  saved_unit: "Fiche de l'unité enregistrée : {nom}.",

  // --- modifier un abri ---
  edit_shelter: "Modifier l'abri",
  edit_shelter_hint: "Chiffres du moment : ils alimentent les tableaux de bord et l'affecteur.",
  tents_hint: "Camp de tentes : la capacité suit le nombre de tentes et leur gabarit.",
  err_occupants: "Les personnes hébergées dépassent la capacité.",
  err_census: "Le recensement par âge dépasse le nombre de personnes hébergées.",
  saved_shelter: "Fiche de l'abri enregistrée : {nom}.",
  unchanged: "Aucune modification à enregistrer.",

  // --- lecture opérationnelle d'un abri ---
  reading: "Lecture opérationnelle",
  reading_hint: "Repères de planification, recalculés à chaque mise à jour de la fiche.",
  places_left: "Places libres",
  places_of: "sur {c}",
  staffing: "Encadrement",
  staffing_ratio: "1 pour {n}",
  staffing_none: "Personne en poste",
  staffing_empty: "Aucun hébergé",
  staffing_need: "{n} encadrants pour tenir 1 pour {r}",
  staff_named: "{n} en poste d'après la liste nominative",
  staff_declared: "{n} déclarés sur la fiche",
  staff_partial: "Liste nominative partielle : {k} inscrits",
  water: "Eau par jour",
  water_value: "{v} m³",
  water_rule: "Sphère : 15 L par personne et par jour au minimum",
  toilets: "Latrines",
  toilets_value: "{n} au minimum",
  toilets_rule: "Sphère : une pour 20 personnes",
  staffing_rule: "Repère de la station : 1 encadrant en poste pour 50 hébergés ; tendu jusqu'à 100",
  level: { ok: "Tenable", tendu: "Tendu", critique: "Critique" },

  // --- vue d'ensemble d'Opsnet ---
  overview_named: "Personnel nominatif des unités",
  overview_engaged: "Ressources des unités engagées",
  overview_relief: "Relèves à prévoir",
  overview_staffing: "Abris sous-encadrés",
  overview_water: "Eau à fournir chaque jour",

  // --- ma responsabilité ---
  resp_roster: "Personnel et véhicules",
  resp_roster_hint: "La liste nominative et le parc de votre entité. Un engagement sur incident se décide au centre de commandement.",
};

export type EntitesDict = typeof ENTITES_FR;
