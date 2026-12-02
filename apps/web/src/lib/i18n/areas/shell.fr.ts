// ============================================================================
// IRIS — chaînes de la coquille et de l'accueil, français (fr)
//
// Un dossier `areas/` par aire de la plateforme : chaque aire a ses trois
// fichiers (fr, en, ar) et son type, déduit du français — une clé absente en
// anglais ou en arabe est une erreur de typage. Voir docs/05-frontend.md § 5.
// ============================================================================

export const SHELL_FR = {
  // --- accueil ---
  hub_eyebrow: "Poste de commandement",
  hub_title: "Bonjour, {nom}",
  hub_title_anon: "Bienvenue",
  hub_subtitle: "Quatre sections couvrent toute la gestion de crise. Choisissez par où commencer.",
  hub_open: "Ouvrir",
  hub_locked: "Non ouvert à ce rôle",
  hub_quick: "Accès rapide",
  hub_status: "Situation en ce moment",
  hub_last_event: "Dernier événement",
  hub_no_event: "Aucun événement dans le fil",
  hub_alert_level: "Niveau d'alerte",
  hub_declare: "Déclarer un incident",
  hub_screens: "{n} écrans",
  hub_enter: "Entrer dans {section}",
  hub_sections: "Les quatre sections",
  // --- les quatre sections ---
  sections: {
    anticipation: {
      tagline: "Veiller, prévoir, planifier",
      desc: "La veille sismique et le fil des événements, la prédiction des risques, les plans ORSEC.",
    },
    capacite: {
      tagline: "Les moyens opérationnels",
      desc: "Unités, Hospinet, morgue, moyens et abris : ce sur quoi le commandement peut compter.",
    },
    operations: {
      tagline: "Conduire la réponse",
      desc: "La mosaïque des incidents, et pour chacun : la carte, la répartition, le triage, les comptes rendus.",
    },
    simulation: {
      tagline: "Jouer un scénario",
      desc: "Panache NRBC, feux de forêt, crues, trafic aérien : mesurer avant d'engager.",
    },
    admin: {
      tagline: "Comptes et réglages",
      desc: "Les utilisateurs, leurs rôles, et les paramètres de la station.",
    },
  },
  // --- chiffres de l'accueil ---
  m_active_incidents: "incidents actifs",
  m_critical: "critiques",
  m_quakes: "séismes suivis",
  m_plans: "plans enregistrés",
  m_units_ready: "unités prêtes",
  m_beds_free: "lits libres déclarés",
  m_shelters: "abris",
  m_simulators: "simulateurs",
  m_chem_incidents: "incidents chimiques actifs",
  m_aircraft: "aéronefs suivis",
  m_mag_max: "magnitude max.",
  m_beds_free_short: "lits libres",
  m_none: "—",
  // --- barre du haut ---
  top_sections: "Sections",
  top_search: "Aller à un écran",
  top_search_placeholder: "Nom d'un écran : hospinet, carte, triage…",
  top_search_empty: "Aucun écran ne correspond.",
  top_search_hint: "↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer",
  top_search_esc: "Échap",
  top_theme_light: "Passer au thème clair",
  top_theme_dark: "Passer au thème sombre",
  top_skip: "Aller au contenu",
  top_home: "Retour à l'accueil",
  top_level_short: "Niveau {n}",
  top_breadcrumb: "Fil d'Ariane",
  top_close_menu: "Fermer le menu",
  top_account: "Compte",
  top_active_incidents: "{n} incidents actifs",
  locked_title: "Écran non ouvert à ce rôle",
  locked_back: "Revenir à l'accueil",
  // --- menu de section ---
  rail_collapse: "Replier le menu",
  rail_expand: "Déplier le menu",
  rail_label: "Écrans de la section",
  // --- pages d'accueil de section ---
  landing_screens: "Écrans de la section",
  landing_open: "Ouvrir",
  // --- une phrase par écran (accueils de section, recherche) ---
  desc: {
    watch: "Niveau d'alerte, séismes récents et fil des événements.",
    seismic: "Activité sismique en direct, alertes nationales.",
    prediction: "Conscience situationnelle et risques calculés par l'IA.",
    analytics: "Indicateurs et tendances des opérations.",
    orsec: "Bilan, moyens engagés et structure de commandement.",
    plans: "Dépôt des plans et listes d'activation.",
    capacity: "Synthèse des moyens : forces, santé, soutien.",
    units: "Les unités, leur posture et leur disponibilité.",
    personnel: "Effectifs, disponibilité et déploiement.",
    opsnet: "Réseau opérationnel des unités et des abris.",
    trackers: "Position des moyens équipés d'un traceur.",
    hospitals: "Réseau hospitalier : lits, réanimation, saturation.",
    morgue: "Sites mortuaires, morgues mobiles, registre.",
    equip: "Catalogue des équipements, stocks et mouvements.",
    shelters: "Occupation, ravitaillement et besoins des abris.",
    myresp: "Le tableau de bord de votre entité.",
    myrespManage: "Mettre à jour les données de votre entité.",
    supervision: "Le tableau de bord de chaque responsable.",
    mosaic: "Tous les incidents en cours, d'un seul regard.",
    incidents: "Liste complète, filtres, archives et sous-incidents.",
    dashboard: "Bilan national, moyens engagés, saturation hospitalière.",
    map: "Carte opérationnelle : couches, relief, météo, convois.",
    dispatch: "Engager les unités, recommandations expliquées.",
    triage: "Compteurs START, zones et flux des victimes.",
    workorders: "Demandes de travaux et leur avancement.",
    damage: "Évaluations EMS-98 et habitabilité.",
    ics: "Formulaires ICS 201 à 214.",
    reports: "Comptes rendus de situation des entités.",
    comms: "Canaux, messages et pièces jointes.",
    simulators: "Tous les simulateurs de la plateforme.",
    simNrbc: "Zones de danger d'un rejet chimique, heure par heure.",
    simFire: "Propagation d'un front de feu selon le vent et le relief.",
    simFlood: "Prévisions de crue et étendue d'une inondation.",
    simAir: "Aéronefs suivis en direct ou en exercice.",
    simulation: "Mesurer l'effet d'un scénario sur la situation globale.",
    chemlib: "Fiches des substances dangereuses, distances ERG.",
    admin: "Comptes, rôles et réglages de la station.",
    users: "Créer les comptes, attribuer les rôles.",
    settings: "Modules, assistant IA, alertes, journal d'audit.",
    assistant: "Assistant IA en langage naturel.",
  },
};

export type ShellDict = typeof SHELL_FR;
