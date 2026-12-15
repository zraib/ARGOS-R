// ============================================================================
// IRIS — chaînes de la coquille et de l'accueil, français (fr)
//
// Un dossier `areas/` par aire de la plateforme : chaque aire a ses trois
// fichiers (fr, en, ar) et son type, déduit du français — une clé absente en
// anglais ou en arabe est une erreur de typage. Voir docs/05-frontend.md § 5.
// ============================================================================

export const SHELL_FR = {
  // --- accueil ---
  hub_locked: "Non ouvert à votre rôle",
  hub_last_event: "Dernier événement",
  hub_declare: "Déclarer un incident",
  // --- fenêtre des sections, posée sur le globe de l'accueil ---
  launcher_title: "Sections",
  launcher_show: "Sections",
  launcher_close: "Fermer la fenêtre des sections",
  launcher_globe: "Globe opérationnel",
  // --- chiffres de l'accueil ---
  m_active_incidents: "Incidents actifs",
  m_critical: "Critiques",
  m_quakes: "Séismes sur 24 h",
  m_units_ready: "Unités prêtes",
  m_mag_max: "Magnitude max.",
  m_beds_free_short: "Lits libres",
  m_none: "—",
  m_feed_down: "Flux sismique indisponible",
  m_none_sr: "aucune donnée",
  m_simulable: "Incidents simulables",
  // --- barre du haut ---
  top_sections: "Sections",
  top_search: "Aller à un écran",
  top_search_placeholder: "Nom d'un écran : hospinet, carte, triage…",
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
  top_active_incidents: "Incidents actifs : {n}",
  locked_title: "Écran non ouvert à votre rôle",
  locked_body: "Votre rôle ne donne pas accès à cet écran. Un administrateur peut l'ouvrir dans les rôles et fonctionnalités.",
  disabled_title: "Écran désactivé",
  disabled_body: "Ce module est désactivé pour toute la station. Un administrateur peut le réactiver dans les paramètres.",
  locked_back: "Revenir à l'accueil",
  notfound_title: "Écran introuvable",
  notfound_body: "Cette adresse ne mène à aucun écran d'IRIS. Vérifiez-la, ou repartez de l'accueil.",
  // --- menu de section ---
  rail_collapse: "Replier le menu",
  rail_expand: "Déplier le menu",
  rail_label: "Menu de la section",
  // --- pages d'accueil de section ---
  landing_screens: "Écrans de la section",
  // --- mots-clés par écran : recherche d'écran, liste des modules (paramètres) ---
  desc: {
    watch: "Niveau d'alerte, séismes récents, fil des événements",
    seismic: "Séismes, alertes sismiques, CSEM",
    prediction: "Niveau de risque, points chauds, facteurs critiques",
    analytics: "Indicateurs, tendances, temps de réponse",
    orsec: "Bilan, moyens engagés, structure de commandement",
    plans: "Plans, listes d'activation",
    capacity: "Forces, santé, soutien",
    units: "Unités, posture, disponibilité",
    personnel: "Effectifs, disponibilité, déploiement",
    opsnet: "Unités, abris, affecteur",
    trackers: "Traceurs GPS, positions, IMEI",
    hospitals: "Hôpitaux, lits, réanimation, saturation",
    morgue: "Sites mortuaires, morgues mobiles, registre des corps",
    equip: "Équipements, stocks, mouvements",
    shelters: "Abris, occupation, ravitaillement",
    myresp: "Tableau de bord de votre entité",
    myrespManage: "Chiffres de votre entité",
    supervision: "Tableaux de bord des responsables",
    mosaic: "Incidents actifs",
    incidents: "Registre, filtres, archives, sous-incidents",
    dashboard: "Bilan national, moyens engagés, saturation hospitalière",
    map: "Carte, couches, relief, météo, convois",
    dispatch: "Engagement des unités, recommandations",
    triage: "START, zones de triage, flux des victimes",
    workorders: "Bons de travail, avancement",
    damage: "EMS-98, habitabilité",
    ics: "Formulaires ICS 201 à 214",
    reports: "Comptes rendus des entités",
    comms: "Canaux, messages, pièces jointes",
    simulators: "NRBC, feux, crues, trafic aérien",
    simNrbc: "Rejet chimique, zones de danger, ERG, ATP-45",
    simFire: "Front de feu, vent, relief",
    simFlood: "Crue, inondation, jauges",
    simAir: "Aéronefs suivis",
    simulation: "Scénario, leviers, risque d'un incident",
    chemlib: "Substances, n° ONU, n° CAS, distances ERG",
    admin: "Comptes, rôles, réglages",
    users: "Comptes, rôles",
    settings: "Modules, assistant IA, alertes, journal d'audit",
    assistant: "Copilot, questions en langage naturel",
  },
};

export type ShellDict = typeof SHELL_FR;
