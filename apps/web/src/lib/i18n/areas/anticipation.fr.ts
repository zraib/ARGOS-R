// IRIS — chaînes de l'aire « anticipation », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans anticipation.en.ts et anticipation.ar.ts.
//
// Typographie : espace insécable ( ) avant « : », « % », « ? », « ! », et
// entre un nombre et son unité. Un compte s'écrit libellé d'abord
// (« Événements : {n} ») : la phrase reste juste à 0, à 1 et au-delà.

export const ANTICIPATION_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Anticipation",
  loading: "Chargement…",
  retry: "Réessayer",
  /** Lien d'un bloc vers son écran : « Ouvrir Sismologie ». */
  open_screen: "Ouvrir {ecran}",

  // --- Veille : la vue d'ensemble de l'accueil de la section ---
  watch: {
    region: "Vue de veille",
    alert_title: "Niveau d'alerte national",
    alert_scale: "Niveau {n} sur 4",
    alert_ladder: "Échelle des niveaux d'alerte",
    orsec_plan: "Plan ORSEC",
    orsec_active: "Déclenché",
    orsec_inactive: "Non déclenché",
    orsec_since: "Depuis",
    orsec_lifted: "Levé le",
    orsec_unknown: "Non communiqué",
    quakes_title: "Activité sismique",
    quakes_scope: "{zone} · magnitude ≥ {m}",
    quakes_count: "Séismes",
    quakes_24h: "Sur 24 h",
    quakes_strongest: "Le plus fort",
    quakes_depth: "{n} km",
    quakes_empty:
      "Aucun séisme enregistré sur le périmètre suivi. Pour élargir la veille, changez le périmètre ou la magnitude minimale dans Sismologie.",
    quakes_loading: "Lecture du flux sismique…",
    feed_title: "Derniers événements",
    feed_empty: "Aucun événement consigné.",
  },

  // --- Sismologie ---
  seis: {
    refresh: "Actualiser",
    refreshing: "Actualisation…",
    scope_label: "Périmètre",
    minmag_label: "Magnitude minimale",
    list_title: "Séismes enregistrés",
    list_count: "Événements : {n}",
    loading: "Lecture du flux sismique…",
    empty: "Aucun séisme pour ce périmètre et cette magnitude minimale. Élargissez le périmètre ou abaissez la magnitude, puis actualisez.",
    depth_avg: "Prof. moyenne",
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
    /** Types d'événement du flux CSEM/EMSC, par code. */
    evtype: {
      ke: "Séisme",
      se: "Séisme suspecté",
      qb: "Tir de carrière",
      ex: "Explosion",
      ls: "Glissement de terrain",
    },
  },

  // --- Prédiction ---
  pred: {
    engine_ai: "Moteur IA",
    engine_ai_model: "Moteur IA · {model}",
    engine_rules: "Moteur de règles",
    updated_at: "Dernier calcul : {t}",
    refresh: "Actualiser",
    refreshing: "Actualisation…",
    offline_badge: "Mode dégradé",
    offline_title: "Moteur IA injoignable",
    offline_text:
      "Les indicateurs ci-dessous sont calculés par le moteur de règles d'IRIS, à partir des données en direct : ils restent exploitables. IRIS sollicite de nouveau le moteur IA à chaque évolution de la situation.",
    init_title: "Première analyse en cours",
    init_text: "Calcul du niveau de risque à partir des incidents, des capacités hospitalières et des moyens.",
    unchanged: "Analyse inchangée : la situation n'a pas évolué depuis le dernier calcul.",
    score_aria: "Score de risque : {n} sur 100",
    /** Sous le score de la jauge : « 55 / 100 ». */
    score_max: "/ 100",
    kpi_incidents: "Incidents actifs",
    kpi_hotspots: "Zones à risque",
    kpi_factors: "Facteurs critiques",
    kpi_flow: "Patients attendus sous 6 h",
    zones: "Zones : {n}",
    detected: "Détectés : {n}",
    /** Après le nombre d'incidents d'une zone : « 3 sur 12 ». */
    of_total: "sur {n}",
    forecast_window: "De 30 min à 12 h",
    horizons: "2 h · 6 h · 24 h",
    horizon: { h2: "+2 h", h6: "+6 h", h24: "+24 h" },
    peak_in: "Pic dans {d}",
    /** Durées : minutes seules, heures seules, heures et minutes, au-delà de deux jours. */
    dur_min: "{m} min",
    dur_h: "{h} h",
    dur_h_min: "{h} h {m} min",
    dur_over_48h: "plus de 48 h",
    patient_one: "patient",
    patients: "patients",
    break_one: "rupture",
    break_many: "ruptures",
    impact: { haut: "Impact fort", moyen: "Impact moyen", faible: "Impact faible" },
    trend: { stable: "Stable", up: "En hausse", down: "En baisse" },
    stock: { ok: "Nominal", attention: "Attention", alerte: "Alerte" },
    /**
     * Phrases du moteur de règles (`lib/ai/situational`) : il désigne la clé et
     * donne les variables, l'écran écrit la phrase. `{n}` et `{total}` sont des
     * comptes, `{p}` un pourcentage déjà mis en forme (« 93 % »).
     */
    sa: {
      syn_red: "Incidents critiques : {n} · hôpital le plus chargé : {p} · priorité : {lieu}.",
      syn_red_no_hospital: "Incidents critiques : {n} · priorité : {lieu}.",
      syn_red_no_zone: "Incidents critiques : {n} · hôpital le plus chargé : {p}.",
      syn_red_bare: "Incidents critiques : {n}.",
      syn_vigilance: "Incidents actifs : {total}, dont critiques : {n} · capacités sous tension.",
      syn_surveillance: "Incidents actifs : {total} · capacités suffisantes · évolution habituelle.",
      syn_calm: "Situation maîtrisée · incidents actifs : {total}.",
      stock_oos: "{nom} · hors service",
      stock_repair: "{nom} · à réparer",
      fac_hospital_load: "Hôpital le plus chargé : {nom} ({ville})",
      fac_hospital_load_no_city: "Hôpital le plus chargé : {nom}",
      fac_hospital_load_high: "Occupation hospitalière très élevée",
      fac_hospital_tension: "Réseau hospitalier sous tension",
      fac_critical_many: "Incidents critiques simultanés",
      fac_critical_one: "Un incident critique actif",
      fac_readiness_low: "Disponibilité opérationnelle des unités insuffisante",
      fac_worsening: "Aggravation rapide sur 48 h",
      fac_improving: "Amélioration notable",
      fac_none: "Situation maîtrisée : aucun facteur critique détecté",
      risk_hospital_sat: "Saturation hospitalière",
      risk_aftershocks: "Répliques sismiques et aggravation du bilan",
      risk_hot_zone: "Dégradation d'une zone critique",
      risk_stable: "Situation stable",
      risk_generic: "Risque opérationnel",
      zone_hospital_network: "Réseau hospitalier",
      zone_epicentre: "Zone épicentrale",
      zone_national: "Territoire national",
      zone_unknown: "Région non précisée",
    },
  },

  // --- Analytique ---
  analytics: {
    as_of: "Au {d}",
    figures: "Chiffres de la station",
  },

  // --- Tableau ORSEC ---
  orsec: {
    level_scale: "Niveau {n} sur 4",
    /** Moyens d'une ligne : « Engagés : 1 965 · disponibles : 1 305 ». */
    engaged_n: "Engagés : {n}",
    available_n: "disponibles : {n}",
    fullscreen_hint: "Affiche le tableau en plein écran pour la salle de crise",
    shelters_active: "Abris actifs",
    plan_label: "Plan ORSEC",
    plan_on: "Déclenché",
    plan_off: "Non déclenché",
    plan_since: "Depuis le {date} · {qui}",
    plan_lifted: "Levé le {date} · {qui}",
    activate: "Déclencher le plan",
    stand_down: "Lever le plan",
    activate_body: "Le déclenchement est inscrit dans la main courante à votre nom, à l'heure du serveur. Tous les postes le voient aussitôt.",
    stand_down_body: "La levée est inscrite dans la main courante à votre nom, à l'heure du serveur.",
    cancel: "Annuler",
    activated: "Plan ORSEC déclenché.",
    stood_down: "Plan ORSEC levé.",
    conflict: "Un autre poste vient de changer l'état du plan. Le tableau est à jour.",
    journal: "Main courante",
    journal_field: "Nouvelle décision",
    journal_ph: "Décision prise et effet attendu",
    journal_hint: "Inscrite à votre nom et à l'heure du serveur. Une entrée ne se modifie pas et ne s'efface pas.",
    record: "Consigner",
    recorded: "Décision consignée.",
    entry_activation: "Plan ORSEC déclenché",
    entry_stand_down: "Plan ORSEC levé",
    journal_partial: "Les {n} entrées les plus récentes sur {total}",
    edit: "Modifier",
    save: "Enregistrer",
    add_row: "Ajouter une fonction",
    remove_row: "Retirer la ligne {n}",
    field_role: "Fonction",
    field_name: "Titulaire",
    row_label: "Ligne {n}",
    rows_max: "{max} lignes au plus.",
    saved: "Liste enregistrée.",
    err_rows: "Chaque ligne demande une fonction et un titulaire.",
    err_short: "La décision est trop courte.",
    err_denied: "Votre rôle ne permet pas ce geste.",
    err_invalid: "Le serveur a refusé la saisie. Vérifiez les champs.",
    err_network: "Le serveur n'a pas répondu. Réessayez.",
    load_error: "Le tableau ORSEC n'a pas pu être lu.",
    loading: "Chargement du tableau…",
    chars: "{n} / {max}",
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
    empty: "Aucun plan enregistré. Les plans viennent du catalogue du serveur IRIS : demandez à un administrateur de les y publier.",
    none_match: "Aucun plan ne correspond à cette recherche ou à ce filtre.",
    reset: "Effacer les filtres",
  },

  // --- Météo d'un point de la carte ---
  weather: {
    unavailable: "Prévisions indisponibles pour ce point. Vérifiez la liaison au serveur IRIS, puis réessayez.",
  },

  // --- Graphiques ---
  charts: {
    empty: "Aucune donnée",
  },
};

export type AnticipationDict = typeof ANTICIPATION_FR;
