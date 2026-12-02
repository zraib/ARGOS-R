// IRIS — chaînes de l'aire « sante », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans sante.en.ts et sante.ar.ts.
//
// Préfixes : `hn_` Hospinet, `ia_` synthèse du réseau, `af_` affecteur,
// `mg_` service morgue, `rs_` « Ma responsabilité », `sv_` supervision.

export const SANTE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Santé et responsabilités",

  // --- Hospinet : écran ---
  hn_view_label: "Vue du réseau",
  hn_filters_label: "Filtrer par catégorie",
  hn_shown: "{n} sur {total} établissements",
  hn_none_match: "Aucun établissement ne correspond à cette recherche.",
  hn_reset_filters: "Effacer les filtres",
  hn_open_record: "Ouvrir la fiche",
  hn_state_unknown: "Non renseigné",
  hn_free_beds: "Lits libres",
  hn_icu_free: "Réanimation libre",
  hn_free_of: "sur {t}",
  hn_detail_tabs: "Rubriques de la fiche",
  hn_close: "Fermer",
  hn_transfers: "Transferts annoncés",
  hn_loading: "Chargement du réseau…",
  hn_empty: "Aucun établissement enregistré dans le réseau.",

  // --- Hospinet : synthèse et graphiques ---
  ia_panel_title: "Synthèse du réseau",
  ia_source_ai: "Rédigée par l'IA locale",
  ia_source_local: "Calcul direct",
  ia_offline_title: "IA locale hors ligne",
  ia_offline_text: "Le modèle local ne répond pas. La synthèse est calculée directement à partir des chiffres déclarés : les valeurs sont exactes, seule la rédaction est plus sobre.",
  ia_facts: "Repères du réseau",
  hn_tense_line: "{t} en tension · {c} confortables",
  hn_details: "Voir le détail",
  hn_ring_share: "soit {p} du parc",
  hn_comfortable_pl: "Confortables",
  hn_tense_pl: "En tension",
  hn_beds_free_pct: "Lits libres ({p})",
  hn_icu_total: "Lits de réanimation",
  hn_icu_net: "Réanimation · {l}",
  hn_occ_of: "{p} d'occupation",
  hn_people: "{n} pers.",
  hn_svc_free: "{f} libres sur {t}",
  hn_data_note: "Chiffres agrégés sur les établissements qui ont déclaré leur occupation.",
  hn_chart_alt_services: "Occupation par service, du plus chargé au moins chargé",
  hn_chart_alt_networks: "Occupation des réseaux militaire et civil",

  // --- Affecteur ---
  af_score_travel: "Trajet",
  af_score_capacity: "Capacité",
  af_score_service: "Services",
  af_bonus_fleet: "+{n} bonus flotte",
  af_estimated: "estimés",
  af_delay: "Délai",
  af_occ_short: "Occupation",
  af_free_short: "Libres",
  af_svc_short: "Services",
  af_min: "{n} min",
  af_km_n: "{n} km",
  af_ranks_line: "Rangs 1 à {n} sur {total}",
  af_col_rank: "Rang",
  af_col_facility: "Établissement",
  af_required_line: "{n} service(s) requis",
  af_open_record: "Ouvrir la fiche de {nom}",
  af_presets: "Villes de référence",
  af_setup: "Paramètres de l'évacuation",
  af_score_bonus: "Bonus",
  af_svc_present: "Disponible",
  af_svc_absent: "Absent",

  // --- éditeur de services ---
  wd_beds_unit: "lits",

  // --- Service morgue ---
  mg_view_label: "Vue du service",
  mg_sites_open: "dont {n} ouverts",
  mg_level_filter: "Filtrer par échelon",
  mg_status_filter: "Filtrer par statut",
  mg_shown: "{n} sur {total}",
  mg_staff_n: "Effectif : {n}",
  mg_see_bodies: "Dossiers du site ({n})",
  mg_close: "Fermer",
  mg_filters: "Filtres du registre",
  mg_site_identity: "Identité du site",
  mg_identity_block: "Identité",
  mg_loading: "Chargement du registre…",
  mg_failed: "Le registre n'a pas répondu.",

  // --- Ma responsabilité ---
  rs_update: "Mettre à jour",
  rs_back: "Retour au tableau de bord",
  rs_declared_at: "Chiffres déclarés le {d}",
  rs_not_declared: "Chiffres jamais déclarés",
  rs_sitrep_due: "Compte rendu attendu toutes les {h} h",
  rs_sitrep_daily: "Compte rendu attendu chaque jour",
  rs_sitrep_late: "Compte rendu en retard de {h} h",
  rs_sitrep_never: "Aucun compte rendu publié",
  rs_of_total: "sur {t}",
  rs_heli_n: "hélicoptères : {n}",
  rs_stock: "En parc",
  rs_figures: "Chiffres à tenir à jour",
  rs_figures_hint: "Ces valeurs alimentent Hospinet, OPSnet et la carte : elles ne valent que si elles sont à jour.",

  // --- Supervision ---
  sv_kind_label: "Nature d'entité",
  sv_entities: "Entités suivies",
  sv_late: "Comptes rendus en retard",
  sv_holders: "Responsables désignés",
  sv_online: "En ligne",
  sv_late_pill: "Compte rendu en retard",
  sv_late_by: "en retard de {h} h",
  sv_search: "Rechercher une entité, une ville…",
  sv_none_match: "Aucune entité ne correspond à cette recherche.",
  sv_no_holder: "Sans responsable",
  sv_beds_free: "{f} / {t} lits libres",
  sv_beds_unreported: "{t} lits · occupation non renseignée",
  sv_unit_line: "{e} personnels · préparation {r} %",
  sv_shelter_line: "{o} / {c} hébergés",
  sv_morgue_line: "{c} emplacements",
};

export type SanteDict = typeof SANTE_FR;
