// IRIS — chaînes de l'aire « capacite », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans capacite.en.ts et capacite.ar.ts.
//
// Typographie : dans les chaînes, une espace insécable (U+00A0, saisie telle
// quelle) précède « : », « % » et « ; », suit « « », précède « » » et sépare un
// nombre de son unité.

export const CAPACITE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Capacité",

  // --- communs aux écrans des forces et du soutien ---
  /** État d'UNE jauge. Toujours écrit : la couleur ne le porte jamais seule. */
  etat: { ok: "Nominal", tendu: "Tendu", critique: "Critique" },
  loading: "Chargement…",
  /** Compteur d'une liste filtrée, lu par les lecteurs d'écran. */
  shown: "{n} affichés sur {total}",
  open_sheet: "Ouvrir la fiche de {nom}",
  /** Complément d'un chiffre clé : « 1 305 » puis « sur 3 450 ». */
  of_total: "sur {t}",
  /** Légende d'une jauge d'occupation : « 120 sur 300 · 40 % ». */
  occupancy_line: "{o} sur {c} · {p}",

  // --- accueil de la section : ce qu'on peut engager maintenant ---
  overview: {
    nothing: "La station n'a encore rien déclaré. Chaque tuile mène à l'écran où le faire.",
    units: "Unités prêtes",
    units_empty: "Aucune unité déclarée",
    strength: "Effectif disponible",
    /** Part de l'EFFECTIF (masculin) ; les unités, elles, sont « Déployées ». */
    strength_deployed: "Déployé",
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
    empty: "Aucune unité déclarée.",
    /** Pour qui peut créer : `{action}` reprend le libellé du bouton de la barre d'outils. */
    empty_manage: "Aucune unité déclarée. Utilisez « {action} » pour créer la première.",
    tabs: "Volets de la fiche",
    equipment_caption: "Équipements de l'unité",
  },

  // --- personnel ---
  personnel: {
    filter: "Filtrer par déploiement",
    caption: "Comptes de la station et leur déploiement",
  },

  // --- OPSnet ---
  opsnet: {
    views: "Vues d'OPSnet",
    census_missing: "Recensement par âge non saisi",
    tents: "Tentes : {n} × {p}",
    need: "Besoin à couvrir",
    result: "Classement",
    units_ranking: "Classement des unités",
    shelters_ranking: "Classement des abris",
    critical: "Abris en rupture d'approvisionnement : {n}.",
    available_now: "{p} de l'effectif disponible immédiatement",
    places_left: "Places restantes : {n}",
    minutes: "{n} min",
    km: "{n} km",
    /** Verdict de l'affecteur : `{besoin}` reprend le libellé du champ et sa valeur. */
    cover_none: "Besoin non couvert par le réseau : {besoin}.",
    cover_ok: "{verdict} : {besoin}.",
    excluded_units: "Unités écartées (hors rayon ou déjà déployées) : {n}.",
    excluded_shelters: "Abris écartés (saturés ou hors rayon) : {n}.",
    no_position: "Abris classés sans temps de route, leur commune étant absente du référentiel : {n}.",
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
    speed: "{v} km/h",
    /** Confirmation d'une suppression définitive : le titre nomme le traceur. */
    delete_title: "Supprimer le traceur « {nom} » ?",
    delete_text: "Le traceur quitte le registre, n'est plus admis à écrire sur la carte et sa trace passée est perdue ; l'archivage, lui, la conserve.",
    deleting: "Suppression…",
    deleted: "Traceur supprimé.",
    delete_failed: "Suppression refusée par le serveur. Vérifiez vos droits et la liaison, puis réessayez.",
  },

  // --- moyens et équipements ---
  equip: {
    views: "Vues de l'inventaire",
    tab_alerts: "Alertes",
    alerts_empty: "Aucun article sous son seuil.",
    search: "Rechercher un article, une unité…",
    catalog_caption: "Articles du catalogue",
    movements_caption: "Mouvements de stock",
    /** Correction et ses causes (les trois autres natures ont leur libellé dans `modules.equip`). */
    mv_adjust: "Correction",
    cause_created: "Mise en service",
    cause_removed: "Retrait du parc",
    col_after: "Stock après",
    record: "Enregistrer un mouvement",
    record_title: "Nouveau mouvement de stock",
    f_type: "Nature",
    f_park: "Parc",
    f_item: "Article",
    f_qty: "Quantité",
    f_counted: "Stock compté",
    in_stock: "En stock : {n}",
    f_source: "Provenance",
    f_source_ph: "Base logistique, achat, don…",
    f_dest: "Destination",
    f_dest_ph: "Zone, poste, hôpital de campagne…",
    f_incident: "Pour l'incident (facultatif)",
    f_incident_none: "Aucun",
    f_to_park: "Parc destinataire",
    f_note: "Note (facultative)",
    f_reason: "Raison (obligatoire)",
    f_note_ph: "Ce qui explique le mouvement…",
    hint_out: "Une destination ou un incident.",
    hint_transfer: "Le parc destinataire reçoit l'article ; il est créé s'il ne l'a pas.",
    hint_adjust: "Saisissez le stock compté ; l'écart est inscrit au journal.",
    too_much: "Pas plus que le stock ({n}).",
    same_count: "Le stock tenu est déjà {n}.",
    no_items: "Ce parc n'a aucun article.",
    submit: "Enregistrer",
    recorded: "Mouvement {id} enregistré.",
    /** Le journal en garde plus que l'écran n'en montre. */
    shown_latest: "Les {n} plus récents sur {total}.",
    err_denied: "Ce compte n'enregistre pas de mouvement pour ce parc.",
    err_missing: "Article, parc ou incident introuvable ; la liste a été relue.",
    err_conflict: "Le stock a changé entre-temps ; relisez-le et réessayez.",
    err_invalid: "Saisie refusée par le serveur ; vérifiez les champs.",
    err_network: "Serveur injoignable ; le mouvement n'est pas enregistré.",
  },

  // --- abris ---
  shelters: {
    filter: "Filtrer par ravitaillement",
    kpi_free: "Places libres",
    kpi_critical: "En rupture",
    search: "Rechercher un abri, une commune…",
    empty: "Aucun abri ouvert.",
    /** Pour qui peut créer : `{action}` reprend le libellé du bouton de la barre d'outils. */
    empty_manage: "Aucun abri ouvert. Utilisez « {action} » pour créer le premier.",
  },

  // --- modales de création ---
  modals: {
    unit_name_ph: "6e Bataillon Médical",
    hospital_name_ph: "Hôpital Militaire de Tanger",
    creating: "Création…",
    failed: "Création refusée par le serveur. Vérifiez vos droits et la liaison, puis réessayez.",
    /** Champ libre sous la cascade région / province / ville, qui le remplit. */
    locality: "Localité (saisie libre)",
    /** L'établissement existe, mais une partie de ses services a été refusée. */
    wards_partial: "Établissement créé, mais services non enregistrés : {n}. Ils restent à déclarer depuis sa fiche.",
    city_help: "Reprise de la liste ci-dessus ; à corriger si la localité n'y figure pas.",
  },
};

export type CapaciteDict = typeof CAPACITE_FR;
