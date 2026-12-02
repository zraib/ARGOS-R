// IRIS — chaînes de l'aire « sante », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans sante.en.ts et sante.ar.ts.
//
// Préfixes : `hn_` Hospinet, `ia_` synthèse du réseau, `af_` affecteur,
// `mg_` service morgue, `rs_` « Ma responsabilité », `sv_` supervision.
//
// Typographie : dans les chaînes, une espace insécable (U+00A0, saisie telle
// quelle) précède « : », « % » et « ; » et sépare un nombre de son unité.
// Un compte s'écrit libellé d'abord (« Services requis : 3 ») : la phrase reste
// juste quel que soit le nombre.

export const SANTE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Santé et responsabilités",
  /** « 3 sur 105 » : une part et son total, dans une tuile ou une jauge. */
  ratio: "{n} sur {total}",

  // --- catégories d'établissement (filtres, légendes, fiches) ---
  kind_short: {
    mil: "Militaire",
    mil_field: "Campagne militaire",
    civ_univ: "Universitaire (CHU)",
    civ_reg: "Régional (CHR)",
    civ: "Civil (CHP)",
    civ_field: "Campagne civil",
  },
  kind_long: {
    mil: "Hôpital militaire",
    mil_field: "Hôpital de campagne militaire",
    civ_univ: "Hôpital universitaire civil",
    civ_reg: "Hôpital régional civil",
    civ: "Hôpital civil",
    civ_field: "Hôpital de campagne civil",
  },

  // --- Hospinet : écran ---
  hn_view_label: "Vue du réseau",
  hn_filters_label: "Filtrer par catégorie",
  hn_shown: "{n} sur {total} établissements",
  hn_none_match: "Aucun établissement ne correspond à cette recherche.",
  hn_reset_filters: "Effacer les filtres",
  hn_state_unknown: "Non renseigné",
  hn_free_beds: "Lits libres",
  hn_icu_free: "Réanimation libre",
  hn_free_of: "sur {t}",
  hn_detail_tabs: "Rubriques de la fiche",
  hn_loading: "Chargement du réseau…",
  hn_empty: "Aucun établissement enregistré dans le réseau.",
  hn_reserved: "Lits réservés : {n}",

  // --- Hospinet : synthèse et graphiques ---
  ia_source_ai: "Rédigée par l'IA locale",
  ia_source_local: "Calcul direct",
  ia_offline_title: "IA locale hors ligne",
  ia_offline_text: "Le modèle local ne répond pas. La synthèse est calculée directement à partir des chiffres déclarés : les valeurs sont exactes, seule la rédaction est plus sobre.",
  ia_facts: "Repères du réseau",
  /**
   * Phrases de la synthèse calculée. Chaque compte suit son libellé : aucune
   * phrase ne dépend du singulier ou du pluriel.
   */
  ia_sum: {
    network: "Réseau Hospinet — établissements permanents : {h} ; hôpitaux de campagne : {c}.",
    none: "Aucun établissement n'a encore déclaré son occupation : lits libres et saturation ne sont pas renseignés.",
    partial: "Chiffres déclarés par {n} des {total} établissements ; les autres ne sont pas renseignés.",
    beds: "Lits : {lits} ; lits libres : {free} ({p}) ; lits de réanimation libres : {reaFree} sur {rea}.",
    state: "État global : {etat} ({p} d'occupation).",
    levels: "Établissements saturés (92 % et plus) : {s} ; tendus (75 à 91 %) : {t} ; nominaux (moins de 75 %) : {r}.",
    net_mil: "Réseau militaire — établissements : {h} ; lits : {lits} ; lits libres : {p}.",
    net_civ: "Réseau civil — établissements : {h} ; lits : {lits} ; lits libres : {p}.",
    field: "Hôpitaux de campagne déployés : {n} ; lits libres : {free} sur {cap} ({p}).",
    busy: "Services les plus chargés : {liste}.",
    busy_item: "{nom} ({p})",
    /** Séparateur d'une énumération dans une phrase. */
    sep: ", ",
    fleet: "Flotte sanitaire — ambulances : {amb} ; hélicoptères médicalisés : {heli}. Effectif médical : {staff}.",
  },
  hn_tense_line: "Tendus : {t} · nominaux : {c}",
  hn_details: "Voir le détail",
  hn_ring_share: "soit {p} du parc",
  hn_comfortable_pl: "Nominaux",
  hn_tense_pl: "Tendus",
  hn_beds_free_pct: "Lits libres ({p})",
  hn_icu_total: "Lits de réanimation",
  hn_icu_net: "Réanimation · {l}",
  hn_occ_of: "{p} d'occupation",
  hn_people: "{n} pers.",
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
  af_min: "{n} min",
  af_km_n: "{n} km",
  af_ranks_line: "Rangs 1 à {n} sur {total}",
  af_col_rank: "Rang",
  af_col_facility: "Établissement",
  af_required_line: "Services requis : {n}",
  af_open_record: "Ouvrir la fiche de {nom}",
  af_presets: "Villes de référence",
  af_setup: "Paramètres de l'évacuation",
  af_score_bonus: "Bonus",
  af_svc_present: "Disponible",
  af_svc_absent: "Absent",

  /**
   * Justification calculée de l'affecteur (modèle local hors ligne). Chaque
   * valeur suit son libellé : aucune phrase ne dépend du singulier ou du pluriel.
   */
  af_just: {
    empty: "Aucun établissement classé dans le périmètre. Étendez le rayon, incluez les hôpitaux de campagne ou réduisez les services requis.",
    empty_radius: "Aucun établissement classé dans un rayon de {km} km. Étendez le rayon, incluez les hôpitaux de campagne ou réduisez les services requis.",
    name_city: "{nom} ({ville})",
    head: "Classement calculé — en tête : {nom} (score : {score} / 100 ; délai : {min} min ; distance : {km} km).",
    row: "· {nom} — score : {score} · délai : {min} min · distance : {km} km · occupation : {p} · services requis présents : {a} sur {b} · lits libres estimés : {lits}.",
    note: "Occupation moyenne des établissements classés : {p}.",
    note_saturated: "Occupation moyenne des établissements classés : {p} ; établissements saturés (92 % et plus) : {n}.",
  },

  // --- éditeur de services ---
  wd_beds_unit: "lits",

  // --- Service morgue ---
  mg_view_label: "Vue du service",
  mg_sites_open: "Ouverts : {n}",
  mg_level_filter: "Filtrer par échelon",
  mg_status_filter: "Filtrer par statut",
  mg_shown: "{n} sur {total}",
  mg_staff_n: "Effectif : {n}",
  mg_see_bodies: "Dossiers du site ({n})",
  mg_close: "Fermer",
  mg_filters: "Filtres du registre",
  mg_site_identity: "Identité du site",
  mg_identity_block: "Identité",
  mg_loading: "Chargement du registre…",
  mg_failed: "Le registre n'a pas répondu. Vérifiez la liaison au serveur IRIS, puis réessayez.",
  mg_pending_n: "À réceptionner : {n}",
  mg_actions: "Actions du service",

  // --- Ma responsabilité ---
  rs_update: "Mettre à jour",
  rs_back: "Retour au tableau de bord",
  rs_declared_at: "Chiffres déclarés le {d}",
  rs_not_declared: "Chiffres jamais déclarés",
  rs_sitrep_due: "Compte rendu attendu toutes les {h} h",
  rs_sitrep_daily: "Compte rendu attendu chaque jour",
  rs_sitrep_late: "Compte rendu en retard de {h} h",
  rs_sitrep_never: "Aucun compte rendu publié",
  rs_of_total: "sur {t}",
  rs_heli_n: "hélicoptères : {n}",
  rs_figures: "Chiffres à tenir à jour",
  rs_figures_hint: "Ces valeurs alimentent Hospinet, OPSnet et la carte : elles ne valent que si elles sont à jour.",

  // --- Supervision ---
  sv_kind_label: "Type d'entité",
  sv_entities: "Entités suivies",
  sv_late: "Comptes rendus en retard",
  sv_holders: "Responsables désignés",
  sv_online: "En ligne",
  sv_late_pill: "Compte rendu en retard",
  sv_late_by: "en retard de {h} h",
  sv_show_all: "Tout afficher ({n})",
  sv_show_less: "Réduire la liste",
  sv_search: "Rechercher une entité, une ville…",
  sv_none_match: "Aucune entité ne correspond à cette recherche.",
  sv_no_holder: "Sans responsable",
  sv_beds_free: "Lits libres : {f} sur {t}",
  sv_beds_unreported: "Lits : {t} · occupation non renseignée",
  sv_unit_line: "Effectif {e} · disponibilité opérationnelle {r}",
  sv_shelter_line: "Hébergés : {o} sur {c}",
  sv_morgue_line: "Emplacements : {c}",
};

export type SanteDict = typeof SANTE_FR;
