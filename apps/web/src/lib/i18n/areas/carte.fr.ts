// IRIS — chaînes de l'aire « carte », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans carte.en.ts et carte.ar.ts.

export const CARTE_FR = {
  /** Titre court de l'aire, repris par ses écrans. */
  title: "Carte et simulateurs",

  // --- habillage de la carte -------------------------------------------------
  tools: "Outils de la carte",
  view_group: "Vue à plat ou en relief",
  view_2d: "2D",
  view_3d: "3D",
  view_2d_hint: "Vue à plat",
  view_3d_hint: "Vue en relief",
  basemap: "Fond de carte",
  recenter: "Recentrer la carte",
  zoom_in: "Zoomer",
  zoom_out: "Dézoomer",
  compass: "Remettre le nord en haut",
  cursor: "Position du curseur",
  ctx_menu: "Actions à cet endroit",
  loading: "Chargement de la carte…",
  wx_timeline: "Ligne de temps météo",
  point_up: "Monter le point {n}",
  point_down: "Descendre le point {n}",
  point_remove: "Retirer le point {n}",

  // --- panneaux --------------------------------------------------------------
  close: "Fermer",
  close_panel: "Fermer le panneau {nom}",
  fold: "Replier",
  fold_panel: "Replier le panneau {nom} pour voir la carte",
  selection: "Sélection",
  deselect: "Fermer la fiche et désélectionner",
  layer_items: "Éléments de la couche {nom}",
  layer_family: "Toutes les couches de la famille {nom}",
  layers_feeds: "Flux externes",
  acft_add: "Suivre un aéronef",
  acft_airborne: "en vol",
  acft_ground: "au sol",

  // --- légende ---------------------------------------------------------------
  lg_symbols: "Symboles",
  lg_quake_strong: "5 et plus",
  lg_quake_moderate: "4 à 4,9",
  lg_quake_light: "3 à 3,9",
  lg_quake_minor: "moins de 3",

  // --- simulateurs -----------------------------------------------------------
  /** Pastille permanente d'un écran de simulation. */
  sim_chip: "Simulation",
  sim_note_fire: "Le front de feu tracé est calculé : une hypothèse de travail, pas une observation.",
  sim_note_flood: "L'inondation tracée est calculée : une hypothèse de travail, pas une observation.",
  sim_note_nrbc: "Le panache tracé est un gabarit de planification : une estimation, pas une mesure.",
  sim_note_air: "Entre deux contacts, la position d'un aéronef est extrapolée : une estimation, pas un relevé.",
  sim_reset: "Réinitialiser",
  sim_cancel_pick: "Annuler le choix du point",
  sec_results: "Résultats",
  sec_scenario: "Scénario",
  sec_weather: "Conditions au point",
  sec_compute: "Calcul",
  sec_zones: "Zones calculées",
  sec_display: "Affichage",
  method: "Méthode et limites",
  impacts_count: "{n} sur {total}",
  fire_lg_new: "Front qui s'allume",
  fire_lg_old: "Flammes installées",
  fire_lg_ember: "Braises",
  flood_views: "Vue du panneau des crues",
  flood_view_feed: "Prévisions",
  flood_view_sim: "Simulateur",
  flood_unverified: "qualité non vérifiée",
  nrbc_loading: "Calcul du panache…",
  nrbc_hide: "Masquer le panache",
  nrbc_zone_none: "non calculée",
  nrbc_zone_hidden: "masquée",
  nrbc_zone_reach: "jusqu'à {km} km sous le vent",
  nrbc_zone_radius: "rayon de {km} km",
};

export type CarteDict = typeof CARTE_FR;
