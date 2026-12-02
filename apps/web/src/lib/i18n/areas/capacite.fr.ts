// IRIS — chaînes de l'aire « capacite », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans capacite.en.ts et capacite.ar.ts.

export const CAPACITE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Capacité",

  // --- communs aux écrans des forces et du soutien ---
  /** État d'une jauge. Toujours écrit : la couleur ne le porte jamais seule. */
  etat: { ok: "Nominal", tendu: "Tendu", critique: "Critique" },
  /** Disponibilité d'UNE unité ; les légendes, au pluriel, gardent `ops_*`. */
  unit_state: { ready: "Prête", standby: "En alerte", deployed: "Déployée" },
  loading: "Chargement…",
  /** Compteur d'une liste filtrée, lu par les lecteurs d'écran. */
  shown: "{n} affichés sur {total}",
  open_sheet: "Ouvrir la fiche de {nom}",

  // --- accueil de la section : ce qu'on peut engager maintenant ---
  overview: {
    heading: "Engageable maintenant",
    nothing: "La station n'a encore rien déclaré. Chaque tuile mène à l'écran où le faire.",
    units: "Unités prêtes",
    units_empty: "Aucune unité déclarée",
    strength: "Effectif disponible",
    strength_empty: "Aucun effectif déclaré",
    beds: "Lits libres",
    beds_empty: "Aucun établissement déclaré",
    beds_unreported: "Aucun établissement n'a déclaré son occupation",
    icu: "Réanimation libre",
    icu_empty: "Aucun lit de réanimation déclaré",
    unreported: "Non renseignés",
    field: "Lits de campagne libres",
    field_sites: "Hôpitaux de campagne",
    field_empty: "Aucun hôpital de campagne déployé",
    morgue: "Sites mortuaires ouverts",
    morgue_places: "Emplacements",
    morgue_full: "Pleins",
    morgue_empty: "Aucun site mortuaire déclaré",
    shelters: "Places d'abri libres",
    shelters_critical: "En rupture",
    shelters_empty: "Aucun abri ouvert",
    stock: "Stocks suffisants",
    stock_low: "Sous le seuil",
    stock_empty: "Aucun article au catalogue",
  },

  // --- unités ---
  units: {
    kpi_total: "Unités",
    filter: "Filtrer par disponibilité",
    all: "Toutes",
    search: "Rechercher une unité, une ville…",
    empty: "Aucune unité déclarée pour l'instant.",
    tabs: "Volets de la fiche",
  },

  // --- personnel ---
  personnel: {
    filter: "Filtrer par déploiement",
  },

  // --- OPSnet ---
  opsnet: {
    views: "Vues d'OPSnet",
    census_missing: "Recensement par âge non saisi",
    tents: "{n} tentes × {p}",
    need: "Besoin à couvrir",
    result: "Classement",
  },

  // --- traceurs ---
  trackers: {
    kpi_declared: "Déclarés",
    kpi_located: "Localisés",
    kpi_no_fix: "Sans position",
    kpi_silent: "Muets",
    scope: "Périmètre de la liste",
    scope_active: "En service",
    scope_all: "Archivés inclus",
    search: "Rechercher un traceur, un IMEI…",
    registry: "Registre des traceurs",
    /** Un traceur sans contact depuis trop longtemps. */
    silent: "Muet",
  },

  // --- moyens et équipements ---
  equip: {
    views: "Vues de l'inventaire",
    tab_alerts: "Alertes",
    alerts_empty: "Aucune référence sous son seuil.",
    search: "Rechercher un article, une unité…",
  },

  // --- abris ---
  shelters: {
    filter: "Filtrer par ravitaillement",
    kpi_free: "Places libres",
    kpi_critical: "En rupture",
    search: "Rechercher un abri, une commune…",
    empty: "Aucun abri ouvert pour l'instant.",
  },

  // --- modales de création ---
  modals: {
    unit_name_ph: "6e Bataillon Médical",
    hospital_name_ph: "Hôpital Militaire de Tanger",
    creating: "Création…",
    failed: "Création refusée par le serveur. Vérifiez vos droits et la liaison, puis réessayez.",
    /** Sous le champ libre « Ville », que la liste du dessus remplit. */
    city_help: "Reprise de la liste ci-dessus ; à corriger si la localité n'y figure pas.",
  },
};

export type CapaciteDict = typeof CAPACITE_FR;
