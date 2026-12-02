// IRIS — chaînes de l'aire « anticipation », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans anticipation.en.ts et anticipation.ar.ts.

export const ANTICIPATION_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Anticipation",
  loading: "Chargement…",
  /** Lien d'un bloc vers son écran : « Ouvrir Sismologie ». */
  open_screen: "Ouvrir {ecran}",

  // --- Veille : la vue d'ensemble de l'accueil de la section ---
  watch: {
    region: "Vue de veille",
    alert_title: "Niveau d'alerte national",
    alert_sub: "Posture nationale et plan ORSEC",
    alert_scale: "Niveau {n} sur 4",
    alert_ladder: "Échelle des niveaux d'alerte",
    orsec_plan: "Plan ORSEC",
    orsec_level: "Niveau {n}",
    orsec_inactive: "Aucun plan activé",
    orsec_activated: "Activation",
    orsec_unknown: "Non renseignée",
    quakes_title: "Activité sismique",
    quakes_scope: "{zone} · magnitude ≥ {m}",
    quakes_count: "Séismes",
    quakes_24h: "Sur 24 h",
    quakes_strongest: "Le plus fort",
    quakes_depth: "{n} km",
    quakes_empty: "Aucun séisme enregistré sur le périmètre suivi.",
    quakes_loading: "Lecture du flux sismique…",
    feed_title: "Derniers événements",
    feed_sub: "Fil de la station",
    feed_empty: "Aucun événement consigné pour l'instant.",
  },

  // --- Sismologie ---
  seis: {
    refresh: "Actualiser",
    refreshing: "Actualisation…",
    scope_label: "Périmètre",
    minmag_label: "Magnitude minimale",
    list_title: "Séismes enregistrés",
    list_count: "{n} événement(s)",
    loading: "Lecture du flux sismique…",
    depth_avg: "Profondeur moyenne",
    details_show: "Afficher le détail",
    details_hide: "Masquer le détail",
    legend: "Échelle de magnitude",
    mag_minor: "Mineur",
    mag_light: "Léger",
    mag_moderate: "Modéré",
    mag_strong: "Fort",
    national: "Territoire national",
    alert_national: "Alerte sismique nationale",
    alert_world: "Notification sismique",
    magnitude: "Magnitude {m}",
  },

  // --- Prédiction ---
  pred: {
    engine_ai: "Moteur IA",
    engine_ai_model: "Moteur IA · {model}",
    engine_rules: "Moteur de règles",
    updated_at: "Calculé à {t}",
    refresh: "Actualiser",
    refreshing: "Actualisation…",
    offline_badge: "Mode dégradé",
    offline_title: "Moteur IA injoignable",
    offline_text:
      "Les indicateurs ci-dessous sont calculés par le moteur de règles d'IRIS, à partir des données en direct : ils restent exploitables. IRIS sollicite de nouveau le moteur IA à chaque évolution de la situation.",
    init_title: "Première analyse en cours",
    init_text: "IRIS rassemble les incidents, les capacités hospitalières et les moyens pour calculer le niveau de risque.",
    unchanged: "Analyse inchangée : la situation n'a pas évolué depuis le dernier calcul.",
    score_aria: "Score de risque : {n} sur 100",
    score_max: "sur 100",
    kpi_incidents: "Incidents actifs",
    kpi_hotspots: "Zones à risque",
    kpi_factors: "Facteurs critiques",
    kpi_flow: "Patients attendus sous 6\u00a0h",
    zones: "{n} zone(s)",
    detected: "{n} détecté(s)",
    forecast_window: "De 30 min à 12 h",
    horizons: "2 h · 6 h · 24 h",
    horizon: { h2: "+2 h", h6: "+6 h", h24: "+24 h" },
    peak_in: "Pic dans {d}",
    patients: "patients",
    break_one: "rupture",
    break_many: "ruptures",
    impact: { haut: "Impact fort", moyen: "Impact moyen", faible: "Impact faible" },
    trend: { stable: "Stable", up: "En hausse", down: "En baisse" },
    stock: { ok: "Nominal", attention: "Attention", alerte: "Alerte" },
    rank: "Rang {n}",
  },

  // --- Analytique ---
  analytics: {
    as_of: "Au {d}",
    figures: "Chiffres de la station",
  },

  // --- Tableau ORSEC ---
  orsec: {
    level_scale: "Niveau {n} sur 4",
    available_n: "{n} disponibles",
    engaged_n: "{n} engagés",
    fullscreen_hint: "Affiche le tableau en plein écran pour la salle de crise",
    shelters_active: "Abris actifs",
  },

  // --- Plans ---
  plans: {
    search_label: "Rechercher un plan",
    count: "{n} sur {total}",
    filter_label: "Filtrer par statut",
    kpi_total: "Plans enregistrés",
    kpi_active: "Actifs",
    kpi_review: "En révision",
    kpi_expired: "Expirés",
    none_match: "Aucun plan ne correspond à ce filtre.",
    reset: "Effacer les filtres",
  },

  // --- Graphiques ---
  charts: {
    empty: "Aucune donnée",
  },
};

export type AnticipationDict = typeof ANTICIPATION_FR;
