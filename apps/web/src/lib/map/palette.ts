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
//  • la carte se lit sur trois fonds — vide sombre, vide clair, imagerie
//    satellite. D'où un liseré d'encre autour de chaque symbole et des
//    étiquettes sur pastille pleine : lisibles sur les trois.
// ============================================================================

/** Encre des liserés : sépare un symbole de n'importe quel fond. */
export const MAP_INK = "#0B110F";
/** Blanc des cernes et des glyphes posés sur une couleur. */
export const MAP_PAPER = "#FFFFFF";
/** Or de l'insigne : unités, itinéraires de convoi, anneau de sélection. */
export const MAP_GOLD = "#D0AB4B";
/** Or clair : glyphe posé sur le vert d'un établissement militaire. */
export const MAP_GOLD_SOFT = "#F5DE9B";
/** Vert de l'insigne : pastille des établissements militaires. */
export const MAP_BRAND = "#1B4D2E";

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
 * Étiquette d'un marqueur : texte blanc sur pastille d'encre presque pleine,
 * cernée d'un filet clair. La pastille porte le contraste sur l'imagerie et sur
 * un fond clair ; le filet la détache d'un fond sombre. `MAP_LABEL_BOX` est la
 * pastille seule, pour une étiquette à plusieurs lignes.
 */
export const MAP_LABEL_BOX = "background:rgba(11,17,15,.86);border-radius:4px;box-shadow:0 0 0 1px rgba(255,255,255,.16);";
export const MAP_LABEL_STYLE = `font:700 9.5px/1.3 Inter,system-ui,sans-serif;color:#fff;padding:0 4px;white-space:nowrap;${MAP_LABEL_BOX}`;

/** Anneau de sélection : or cerné d'encre, visible sur clair comme sur sombre. */
export const MAP_SELECT_RING = `box-shadow:0 0 0 2px ${MAP_INK},0 0 0 4.5px ${MAP_GOLD},0 0 14px 4px rgba(208,171,75,.55);`;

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

/** Sites mortuaires : mobile déployée, régionale, de ville, pleine. */
export const MORGUE_COLOR = { mobile: "#D97706", regional: "#334155", city: "#64748B", full: "#991B1B" } as const;

/** Abris, par saturation : sarcelle (places), ambre (sous tension), rouge (complet). */
export const SHELTER_COLOR = { ok: "#0D9488", tight: "#CA8A04", full: "#B91C1C" } as const;

/** Séismes, par classe de magnitude (< 3, 3–4, 4–5, ≥ 5). */
export const QUAKE_CLASS_COLOR = { minor: "#94A3B8", light: "#FBBF24", moderate: "#F59E0B", strong: "#EF4444" } as const;

/** Rôle d'un aéronef suivi. Le rouge reste à l'évacuation sanitaire. */
export const AIRCRAFT_ROLE_COLOR = {
  waterbomber: "#F59E0B",
  helicopter: "#38BDF8",
  observation: "#A3E635",
  transport: "#C4B5FD",
  medevac: "#F87171",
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
  detour: "#FACC15",
} as const;
