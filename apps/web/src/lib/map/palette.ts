// ============================================================================
// lib/map/palette.ts — les couleurs de la carte, en un seul endroit.
//
// Un marqueur MapLibre est du HTML injecté ou une couche WebGL : ni l'un ni
// l'autre ne lit les classes du thème. Ses couleurs sont donc écrites ICI, une
// fois, et nulle part ailleurs — les panneaux et la légende relisent les mêmes
// constantes, si bien qu'un symbole et sa légende ne peuvent pas diverger.
//
// Trois règles :
//  • un ÉTAT reprend la couleur d'état du design system (rouge critique, ambre
//    tendu, vert nominal, bleu information, ardoise neutre) ; l'or est celui de
//    l'insigne et dit « nos forces » ;
//  • une ZONE D'ALÉA (panache, crue) garde son échelle chaude rouge → orange →
//    jaune, toujours doublée d'un libellé ;
//  • la carte se lit sur un plan clair comme sur l'imagerie satellite : chaque
//    repère a un liseré blanc et une ombre, chaque nom est cerné (`pins.css`).
// ============================================================================

/** Encre des liserés : sépare un symbole de n'importe quel fond. */
export const MAP_INK = "#0B110F";
/** Blanc des cernes et des glyphes posés sur une couleur. */
export const MAP_PAPER = "#FFFFFF";
/** Or de l'insigne : les ordres en cours. */
export const MAP_GOLD = "#D0AB4B";

/** Couleurs d'état, alignées sur le design system. */
export const MAP_STATE = {
  danger: "#EF4444",
  warn: "#F59E0B",
  ok: "#10B981",
  info: "#3B82F6",
  neutral: "#94A3B8",
} as const;

/**
 * Niveau d'alerte national (1 routine → 4 urgence nationale) : les couleurs de
 * la pastille de niveau de la barre du haut (emerald, amber, orange, danger),
 * reprises par le contour du pays vu de l'espace.
 */
export const ALERT_LEVEL_COLOR = {
  1: "#10B981",
  2: "#F59E0B",
  3: "#F97316",
  4: "#EF4444",
} as const;

/** Outil de mesure : un cyan hors de toute échelle d'état, pour ne rien signifier d'autre. */
export const MAP_MEASURE = "#38BDF8";

/**
 * Étiquette à plusieurs lignes (une ville et sa température) : texte blanc sur
 * pastille d'encre presque pleine, cernée d'un filet clair. La pastille porte le
 * contraste sur l'imagerie et sur un fond clair ; le filet la détache d'un fond
 * sombre.
 */
export const MAP_LABEL_BOX = "background:rgba(11,17,15,.86);border-radius:4px;box-shadow:0 0 0 1px rgba(255,255,255,.16);";

/** Zones du panache NRBC, par niveau. */
export const NRBC_LEVEL_COLOR = {
  danger: "#EF4444",
  protection: "#F97316",
  vigilance: "#FACC15",
} as const;

/** Nappe de fumée du panache : cœur (gravité) et traîne (dilution), par niveau. */
export const NRBC_SMOKE_COLOR = {
  envelope: { core: "#DC2626", tail: "#FCA5A5" },
  protection: { core: "#F97316", tail: "#FED7AA" },
  vigilance: { core: "#EAB308", tail: "#FEF3C7" },
} as const;

/** Gravité d'une jauge de crue — la même sur la carte et dans le panneau. */
export const FLOOD_SEVERITY_COLOR = {
  extreme: "#DC2626",
  severe: "#F97316",
  above_normal: "#EAB308",
  no_flooding: "#3B82F6",
  unknown: "#94A3B8",
} as const;

/** Cartes d'inondation publiées : trois bleus, du plus probable au moins probable. */
export const FLOOD_MAP_COLOR = { high: "#1D4ED8", medium: "#3B82F6", low: "#93C5FD" } as const;

/** Point de départ d'une simulation, par aléa. */
export const SEED_COLOR = { flood: "#2563EB", fire: "#F97316" } as const;

/** Séismes, par classe de magnitude (< 3, 3–4, 4–5, ≥ 5). */
export const QUAKE_CLASS_COLOR = { minor: "#94A3B8", light: "#FBBF24", moderate: "#F59E0B", strong: "#EF4444" } as const;

/** Rôle d'un aéronef suivi : des teintes foncées, qui portent un signe blanc. */
export const AIRCRAFT_ROLE_COLOR = {
  waterbomber: "#B45309",
  helicopter: "#0369A1",
  observation: "#4D7C0F",
  transport: "#6D28D9",
  medevac: "#BE123C",
} as const;

/**
 * Tracés de la conduite, par consigne : rouge où personne ne passe, bleu où
 * seuls les secours passent, orange où la population doit partir, vert par où
 * elle sort, jaune pour la déviation des autres.
 */
export const TRACING_COLOR = {
  forbidden: "#EF4444",
  closed: "#EF4444",
  rescue: "#3B82F6",
  evacuate: "#F97316",
  evacuation: "#10B981",
  detour: "#CA8A04",
} as const;

/** Croquis : des teintes franches, sans consigne attachée ; son auteur choisit. */
export const SKETCH_COLOR = {
  blue: "#1D4ED8",
  red: "#DC2626",
  orange: "#EA580C",
  green: "#15803D",
  violet: "#7E22CE",
  black: "#111827",
} as const;
