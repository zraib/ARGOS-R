// ============================================================================
// lib/map/pins.ts — les repères de la carte (ADR 0087)
//
// UN dessin pour tous : une pastille de couleur, un pictogramme blanc, un
// liseré blanc, une ombre douce, un nom dessous. Trois formes, et chacune dit
// une chose :
//   - la GOUTTE, pointe sur le lieu : une opération ;
//   - le CARRÉ ARRONDI : un moyen militaire ;
//   - le ROND : un moyen civil.
// La couleur dit la famille (forces, secours civils, santé, abri, morgue,
// convoi) ; le pictogramme dit la chose. Un état qui compte (gravité, abri
// plein, convoi en retard) se lit sur la pastille de coin, jamais sur la seule
// couleur.
//
// Fonctions PURES, qui rendent du HTML : la carte, la légende, la recherche et
// les fiches dessinent les mêmes repères. L'allure est dans `pins.css`.
// ============================================================================

/** `spot` : un constat, pas un moyen ; un disque blanc, cerclé de la couleur de son état. `name` : pas de pastille, le nom seul d'une zone ou d'un itinéraire, avec sa couleur. */
export type PinShape = "drop" | "square" | "round" | "tag" | "puck" | "spot" | "name";

export interface PinSpec {
  shape: PinShape;
  color: string;
  /** Le pictogramme : l'intérieur d'un SVG 24 × 24, dessiné en `currentColor`. */
  glyph: string;
  /** Diamètre en pixels (la goutte y ajoute sa pointe). */
  size: number;
  /** Nom écrit sous le repère, quand il a la place. */
  label?: string;
  /** Pastille de coin : un chiffre, un signe court. */
  badge?: { text: string; color: string; sev?: boolean };
  /** Coche : l'opération est close. */
  done?: boolean;
  selected?: boolean;
  /** Une opération en cours respire ; rien d'autre ne bouge. */
  live?: boolean;
  /** Contour seul : position estimée, moyen seulement prévu. */
  hollow?: boolean;
  /** Estompé : information ancienne. */
  faded?: boolean;
  /** Un texte posé sur la carte (`name`) : écrit dans sa couleur, sans puce. */
  written?: boolean;
  /** Cap, en degrés : le pictogramme tourne, le nom reste droit. */
  heading?: number;
}

/** Échappe un texte saisi avant de l'écrire dans du HTML. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const svg = (inner: string, size: number, box = "0 0 24 24") => `<svg width="${size}" height="${size}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;

/** Le contour de la goutte, dans une boîte 40 × 50 ; la pointe est au milieu du bas. */
const DROP = "M20 48.5c-1.1 0-1.9-.7-2.5-1.7C14 40.6 3 31.8 3 19a17 17 0 0 1 34 0c0 12.8-11 21.6-14.5 27.8-.6 1-1.4 1.7-2.5 1.7z";

export const pinHeight = (p: Pick<PinSpec, "shape" | "size">): number => (p.shape === "drop" ? Math.round(p.size * 1.25) : p.size);

/** La largeur d'un nom de zone, à l'estime : ce que `declutter` réserve. */
export const nameWidth = (label: string): number => Math.min(200, 16 + label.length * 6.6);

export function pinHTML(p: PinSpec): string {
  if (p.shape === "name") return `<div class="pin pin-name ${p.selected ? "est-choisi" : ""} ${p.written ? "est-ecrit" : ""}" style="--pin:${p.color}"><span class="pin-nom" dir="auto"><span>${esc(p.label ?? "")}</span></span></div>`;
  const h = pinHeight(p);
  const turn = p.heading === undefined ? "" : ` style="transform:rotate(${Math.round(p.heading) % 360}deg)"`;
  const glyph = `<span class="pin-glyph"${turn}>${p.shape === "tag" ? esc(p.glyph) : svg(p.glyph, Math.round(p.size * 0.6))}</span>`;
  const body =
    p.shape === "drop"
      ? `<svg class="pin-drop" width="${p.size}" height="${h}" viewBox="0 0 40 50" aria-hidden="true"><path d="${DROP}"/></svg>${glyph}`
      : glyph;
  const classes = ["pin", `pin-${p.shape}`, p.selected && "est-choisi", p.live && "est-vif", p.hollow && "est-creux", p.faded && "est-ancien"].filter(Boolean).join(" ");
  const width = p.shape === "tag" ? "" : `width:${p.size}px;`;
  return (
    `<div class="${classes}" style="--pin:${p.color};--pin-h:${h}px;${width}height:${h}px">` +
    `<span class="pin-corps">${body}</span>` +
    (p.badge ? `<span class="pin-coin"${p.badge.sev ? " data-sev" : ""} style="background:${p.badge.color}">${esc(p.badge.text)}</span>` : "") +
    (p.done ? `<span class="pin-coin" data-clos style="background:#4B5563">${svg(`<path d="M6 12.5l4 4 8-9" ${LINE}/>`, 10)}</span>` : "") +
    `<span class="pin-point" aria-hidden="true"></span>` +
    (p.label ? `<span class="pin-nom" dir="auto">${esc(p.label)}</span>` : "") +
    "</div>"
  );
}

// ---------------------------------------------------------------------------
// Les couleurs des familles
// ---------------------------------------------------------------------------

export const PIN_COLOR = {
  /** Opérations, par gravité. */
  critical: "#DC2626",
  moderate: "#EA7317",
  low: "#CA8A04",
  closed: "#6B7280",
  /** Moyens. */
  military: "#3F6B3A",
  civil: "#2563EB",
  health: "#DB2777",
  shelter: "#7C3AED",
  morgue: "#475569",
  convoy: "#0F766E",
  late: "#B45309",
  /** Pastilles de coin. */
  ok: "#15803D",
  tight: "#B45309",
  full: "#B91C1C",
} as const;

// ---------------------------------------------------------------------------
// Les pictogrammes
// ---------------------------------------------------------------------------

const LINE = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const fill = (d: string) => `<path fill="currentColor" d="${d}"/>`;
const evenodd = (d: string) => `<path fill="currentColor" fill-rule="evenodd" d="${d}"/>`;
/** Un pictogramme au trait, donné par son tracé (`lib/icons`, ou le type d'incident choisi dans les Paramètres). */
export const strokeGlyph = (d: string): string => `<path d="${esc(d)}" ${LINE}/>`;

const STAR = "M12 2.8l2.75 5.9 6.45.75-4.75 4.45 1.25 6.4L12 17.15 6.3 20.3l1.25-6.4L2.8 9.45l6.45-.75z";
const SHIELD = "M12 2.3l7.8 2.9v6.1c0 5-3.3 8.4-7.8 10.4-4.5-2-7.8-5.4-7.8-10.4V5.2z";

export const GLYPH = {
  // --- forces : un signe par corps ---
  far: fill(STAR),
  gr: evenodd(`${SHIELD} M12 7.2l1.35 2.75 3.05.45-2.2 2.15.5 3L12 14.1l-2.7 1.45.5-3-2.2-2.15 3.05-.45z`),
  dgsn: evenodd(`${SHIELD} M8.3 10.6v2.5l2.9 2.9 5-5.2V8.3l-5 5.2z`),
  pc: evenodd("M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19z M12 6.8l5.6 9.7H6.4z"),
  fa: `<path d="M5 8l7 4.5L19 8 M5 13.5L12 18l7-4.5" ${LINE}/>`,
  unit: fill("M8.7 11.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z M2.3 19.5c0-3.7 2.8-6.3 6.4-6.3s6.4 2.6 6.4 6.3z M16.4 11.4a2.8 2.8 0 1 0-.9-5.45 5 5 0 0 1-.6 5c.45.3.95.45 1.5.45z M16.8 19.5h4.9c0-3.3-2.2-5.7-5.2-5.9-.5 0-.95.05-1.4.15 1.05 1.4 1.7 3.3 1.7 5.75z"),
  // --- santé : l'hôpital, l'hôpital de campagne sous sa tente ---
  hospital: '<path d="M7.2 5v14 M16.8 5v14 M7.2 12h9.6" fill="none" stroke="currentColor" stroke-width="3.3" stroke-linecap="round"/>',
  field: evenodd("M12 3.2L1.8 20.2h20.4z M10.9 10.8h2.2v2.6h2.6v2.2h-2.6v2.6h-2.2v-2.6H8.3v-2.2h2.6z"),
  shelter: evenodd("M12 2.9L2.4 11h2.5v9.3h14.2V11h2.5z M10 13.2h4v7.1h-4z"),
  // Un corps allongé, sous un drap : aucun signe religieux.
  morgue: fill("M5.6 7.3a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6z M9.3 8.3h7.2a4.7 4.7 0 0 1 4.7 4.5H9.3z M2.5 14.3h19v2.3h-1.7v3h-2.3v-3h-11v3H4.2v-3H2.5z"),
  // --- barrages : la barre du sens interdit, ouverte au milieu quand les secours passent ---
  closedRoad: fill("M3.5 9.3h17v5.4h-17z"),
  rescueRoad: fill("M3.5 9.3h5.8v5.4H3.5z M14.7 9.3h5.8v5.4h-5.8z"),
  zone: `<path d="M12 3.8l8 5.6-2.6 10H6.6L4 9.4z" ${LINE}/>`,
  route: `<path d="M5 19.5c.5-7.5 6-4.5 7.5-8.5S15.5 5 19.5 4.5" ${LINE}/>`,
  // --- convois et suivis ---
  convoy: evenodd("M2.2 5.5h11.6v10.3H2.2z M15 8.8h3.7l3.1 3.7v3.3H15z M6.3 14.3a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z M17.3 14.3a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z"),
  heading: fill("M12 2.7l7.3 17.6c.2.6-.4 1.1-.95.85L12 18l-6.35 3.15c-.55.25-1.15-.25-.95-.85z"),
  // --- opérations : un signe par type livré ; les autres prennent le leur dans les Paramètres ---
  alert: `<path d="M12 5v8.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="18.7" r="2" fill="currentColor"/>`,
  earthquake: `<path d="M2.5 13h4l2.3-7 3.7 12.5 3-9 1.5 3.5h4.5" ${LINE}/>`,
  flood: `<path d="M2.5 8.5c1.6-1.6 3.2-1.6 4.75 0s3.15 1.6 4.75 0 3.15-1.6 4.75 0 3.15 1.6 4.75 0 M2.5 15c1.6-1.6 3.2-1.6 4.75 0s3.15 1.6 4.75 0 3.15-1.6 4.75 0 3.15 1.6 4.75 0" ${LINE}/>`,
  wildfire: evenodd("M12.6 1.8c.6 4.3 6.3 6.3 6.3 12.4a6.9 6.9 0 0 1-13.8 0c0-2.7 1.1-4.6 2.7-6.4.2 1.9 1 3 2.1 3.3-.1-3.7.4-6.9 2.7-9.3z M12.1 13.2c-1.5 1.4-2.3 2.4-2.3 3.8a2.3 2.3 0 0 0 4.6 0c0-1.4-.8-2.4-2.3-3.8z"),
  landslide: evenodd("M9.8 5.2L1.8 20h20.4L15.6 8.3l-2.5 3.6z M17.9 2.5a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2z"),
  industrial: fill("M2.5 20.5V9.3l5.3 3.9V9.3l5.3 3.9V3.5h6.4l1 17z"),
} as const;

/** Les sortes de croquis : la palette du dessin, les listes et les fiches. */
export const SKETCH_GLYPH = {
  point: `<path d="M7 21V4 M7 4.5h10.5l-2.8 3.7 2.8 3.8H7" ${LINE}/>`,
  text: `<path d="M5 6.5V4.5h14v2 M12 4.5v15 M9 19.5h6" ${LINE}/>`,
  arrow: `<path d="M5 19L18.5 5.5 M10 5h9v9" ${LINE}/>`,
  line: `<path d="M4 18.5l5-8 5.5 4.5L20 5.5" ${LINE}/>`,
  free: `<path d="M3.5 15c2.5-9 6-9 6-3.5s-3 7 0 7.5 4.5-8 7.5-8 1 6.5 3.5 5.5" ${LINE}/>`,
  zone: `<path d="M12 3.8l8 5.6-2.6 10H6.6L4 9.4z" ${LINE}/>`,
  circle: `<circle cx="12" cy="12" r="7.5" ${LINE}/>`,
} as const;

/** Les types livrés dont le pictogramme plein remplace le tracé au trait. */
const PLAIN_TYPES: Record<string, string> = { earthquake: GLYPH.earthquake, flood: GLYPH.flood, wildfire: GLYPH.wildfire, landslide: GLYPH.landslide, industrial: GLYPH.industrial };

/** Le pictogramme d'un type d'incident : le nôtre s'il est livré, sinon celui choisi dans les Paramètres. */
export function typeGlyph(type: string, icon: string | undefined): string {
  return PLAIN_TYPES[type] ?? (icon ? strokeGlyph(icon) : GLYPH.alert);
}
