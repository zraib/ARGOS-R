// IRIS — chaînes de l'aire « conduite », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans conduite.en.ts et conduite.ar.ts.
//
// Une branche par écran : répartition, triage, bons de travail, dommages, ICS,
// comptes rendus, centre de communication. Les libellés qui existaient déjà
// restent dans `modules.*` et `translations.*` ; ne vit ici que ce qui manquait.

export const CONDUITE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Conduite et suivi",

  // --- commun aux écrans de l'aire ---
  loading: "Chargement…",
  load_failed: "Chargement impossible. Vérifiez la liaison au serveur IRIS, puis réessayez.",
  retry: "Réessayer",
  no_match: "Aucune ligne ne correspond à ces filtres.",
  clear_filters: "Effacer les filtres",
  all: "Tous",
  all_f: "Toutes",

  // --- répartition ---
  dispatch: {
    views: "Vue de la répartition",
    view_desk: "Répartition",
    view_engaged: "Engagements",
    view_moves: "Mouvements",
    needs_title: "Besoins à traiter",
    needs_hint: "Choisissez un besoin : les unités se classent pour lui.",
    grp_requests: "Demandes de moyens",
    grp_incidents: "Incidents actifs",
    no_requests: "Aucune demande de moyens en attente.",
    no_incidents: "Aucun incident actif.",
    waiting: "En attente",
    engaged_count: "{n} engagée(s)",
    none_engaged: "Aucun moyen engagé",
    reco_why: "Arrive en {eta} min, couvre {m} capacité(s) requise(s) sur {r}, disponibilité opérationnelle de {p} %.",
    reco_none: "Aucune unité ne répond à ce besoin.",
    reco_reason: "Recommandation appliquée — score {score}/100, ETA {eta} min",
    apply_reco: "Appliquer la recommandation",
    score_max: "sur 100",
    cap_ok: "Capacité couverte",
    cap_missing: "Capacité manquante",
    ranked_hint: "Classées pour le besoin sélectionné",
    rank: "Rang {n}",
    weights_toggle: "Régler les priorités du classement",
    st_issued: "En attente",
    st_accepted: "Engagée",
    st_in_progress: "En route",
    eng_empty: "Aucune unité engagée pour l'instant.",
    col_incident: "Incident",
    col_state: "État",
    col_issued: "Émis à",
    col_reason: "Motif",
    engage_named: "Engager {nom}",
    relieve_named: "Relever {nom}",
    delay_min: "+{n} min",
    kinds: {
      logistics: "Logistique",
      evac: "Évacuation sanitaire",
      shelter: "Abris",
    },
    caps: {
      sar: "Recherche et sauvetage",
      genie: "Génie",
      hydraulique: "Hydraulique",
      medical: "Médical",
      logistique: "Logistique",
      nrbc: "NRBC",
      aeroporte: "Aéroporté",
      eau: "Eau et potabilisation",
      transmissions: "Transmissions",
    },
  },

  // --- triage ---
  triage: {
    legend: "Code couleur START",
    names: { red: "Rouge", yellow: "Jaune", green: "Vert", black: "Noir" },
    meanings: {
      red: "Urgence absolue",
      yellow: "Urgence relative",
      green: "Blessés légers",
      black: "Décédés",
    },
    share: "{p} % des victimes",
    total: "{n} victimes triées",
    zone_total: "{n} victimes",
    victims_title: "Victimes récentes",
    filter: "Filtrer les victimes par catégorie",
    victims_none: "Aucune victime dans cette catégorie.",
    zones_none: "Aucune zone de triage ouverte.",
  },

  // --- bons de travail ---
  orders: {
    views: "Vue des bons de travail",
    view_board: "Tableau",
    view_list: "Liste",
    board_only_cancelled: "Aucun bon en cours. Bons annulés : {n}, visibles dans la liste.",
    board_see_list: "Voir la liste",
    open_order: "Ouvrir un bon",
    kpi_verified: "Vérifiés",
    unassigned: "Sans exécutant",
    search_ph: "Rechercher un bon (réf., objet, unité)…",
    col_empty: "Aucun bon",
    open_named: "Ouvrir le bon {id}",
    next_step: "Étape suivante",
  },

  // --- évaluation des dommages ---
  damage: {
    filter: "Filtrer par habitabilité",
    search_ph: "Rechercher (bâtiment, zone, évaluateur)…",
    list_title: "Fiches d'évaluation",
  },

  // --- formulaires ICS ---
  ics: {
    kpi_forms: "Formulaires",
    kpi_approved: "Approuvés",
    kpi_review: "En révision",
    kpi_draft: "Brouillons",
    filter: "Filtrer par statut",
    search_ph: "Rechercher (code, intitulé, auteur)…",
    open_incident: "Ouvrir l'incident {id}",
  },

  // --- comptes rendus ---
  reports: {
    views: "Vue des comptes rendus",
    view_published: "Publiés",
    view_late: "En retard",
    kpi_overwhelmed: "Entités débordées",
    kpi_strained: "Entités tendues",
    filter: "Filtrer par état",
    state_all: "Tous les états",
    kind_label: "Type d'entité",
    kind_all: "Toutes les entités",
    search_ph: "Rechercher (entité, auteur, besoins)…",
    publish: "Rendre compte",
    open_named: "Ouvrir {ref}",
    figures: "Chiffres figés à la publication",
    late_none: "Toutes les entités sont à jour de leur compte rendu.",
    col_last: "Dernier compte rendu",
    col_overdue: "Retard",
    never: "Jamais rendu compte",
    overdue_min: "{n} min",
    overdue_h: "{h} h {m} min",
    cadence: "Cadence attendue : un compte rendu toutes les {n} min.",
    snap: {
      lits: "Lits",
      occ: "Lits occupés",
      rea: "Lits de réanimation",
      reaOcc: "Réanimation occupée",
      staff: "Personnel",
      amb: "Ambulances",
      heli: "Hélicoptères",
      eff: "Effectif",
      readiness: "Disponibilité opérationnelle (%)",
      capacity: "Capacité",
      occupants: "Occupants",
      libres: "Places libres",
    },
  },

  // --- centre de communication ---
  comms: {
    channels: "Canaux",
    filter_ph: "Filtrer les canaux…",
    no_channel: "Aucun canal pour l'instant.",
    no_match: "Aucun canal ne correspond.",
    unread: "{n} non lu(s)",
    restricted: "Canal restreint",
    you: "Vous",
    thread_empty: "Aucun message dans ce canal pour l'instant.",
    pick_channel: "Choisissez un canal pour lire et écrire.",
    thread_label: "Fil du canal {canal}",
    message_label: "Message pour {canal}",
    dm: "Ouvrir une conversation directe avec {nom}",
    speaking: "Parle",
    channel_members: "Dans ce canal",
    manage: "Gérer",
    new_channel_in: "Nouveau canal dans {nom}",
    group_empty: "Aucun canal dans ce groupe.",
  },
};

export type ConduiteDict = typeof CONDUITE_FR;
