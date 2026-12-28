// Les couleurs de la maquette, toutes ici (règle du design system : une
// couleur écrite en dur ne vit que dans un fichier de constantes).
//
// Les MATIÈRES (toile, enduit, terre, métal) sont celles d'une maquette
// d'architecte : elles ne changent pas avec le thème, c'est la lumière qui
// change. Les couleurs qui VEULENT DIRE quelque chose (âges, section, manque
// déclaré) sont lues dans les variables CSS, comme dans les graphiques.

import { Color, SRGBColorSpace } from "three";
import { CABIN } from "../swatches";

const c = (hex: number) => new Color(hex);

export const MATTER = {
  // toiles
  canvasFamily: c(0xeee6d3),
  canvasCollective: c(0xcfc8a8),
  canvasMarquee: c(0xf4f2ec),
  canvasEdge: c(0xb9ae93),
  canvasDark: c(0x4a4338),
  rope: c(0xd9d2c0),
  pole: c(0x8b8f8c),
  sheet: c(0x6f8b99),
  // bâti
  ochre: c(0xdcb18d),
  sand: c(0xe6c9a3),
  rose: c(0xd0a08a),
  lime: c(0xf0e8da),
  plinth: c(0xa39889),
  trim: c(0xf7f3ea),
  tile: c(0x3f7d5a),
  slab: c(0xcfc9bd),
  floor: c(0xdcd3c3),
  roof: c(0xd9d1c2),
  door: c(0x2f6b6a),
  frame: c(0xf4f1ea),
  glass: c(0x9fc3cf),
  metal: c(0xb9c1c2),
  cladding: c(0xd5dad8),
  dark: c(0x3d4543),
  board: c(0x2e4a3c),
  // terrain
  earth: c(0xdccbad),
  earthDry: c(0xd0b998),
  scrub: c(0xa9ad7f),
  rock: c(0xb9a288),
  path: c(0xe9dcc4),
  road: c(0xa19c95),
  paving: c(0xdcd6ca),
  turf: c(0x86a56b),
  line: c(0xf3f1e8),
  strata: c(0xb89d7c),
  // végétation
  trunk: c(0x7a5b41),
  leaf: c(0x88a06a),
  leafDark: c(0x64815a),
  // services
  tank: c(0x5f9fb5),
  tankSoft: c(0x7fb3bd),
  cabin: new Color(CABIN.now),
  cabinLater: new Color(CABIN.later),
  cabinDoor: c(0xeaf1f2),
  cabinRoof: c(0x587f8d),
  crate: c(0xc99c62),
  aid: c(0x2f8f5b),
  white: c(0xffffff),
  flagRed: c(0xc1272d),
  flagGreen: c(0x006233),
  play: [c(0xd9775f), c(0xe0b04c), c(0x5f9fb5), c(0x7f9f5f)],
  /** Couvertures des lits pris. */
  blankets: [c(0xa65f4c), c(0x5d7f8c), c(0xb08d4c), c(0x6f8560), c(0x8a6a80)],
  mattress: c(0xf0ece3),
  /** Peau et ombre d'une silhouette : une seule teinte neutre pour tous. */
  head: c(0xb98d6d),
} as const;

/** Le blanc de plâtre des volumes qu'on met en retrait (lectures Occupation et Services). */
export const CLAY = { light: c(0xe9e7e1), dark: c(0x8f9a95) } as const;

export const LIGHT = {
  noon: c(0xfff3e0),
  low: c(0xffb070),
  sky: c(0xdfeaf2),
  bounce: c(0xc9ad86),
  moon: c(0x8fb0e0),
  night: c(0x2b3a55),
  nightBounce: c(0x141a26),
  lamp: c(0xffd9a0),
} as const;

/** Le fond derrière la maquette, du zénith à l'horizon : jour (deux thèmes), crépuscule, nuit. */
export const SKY = {
  dayLight: ["#dfe8ec", "#f5f3ee"],
  dayDark: ["#22312e", "#17211e"],
  dusk: ["#4a4a68", "#d59a74"],
  night: ["#070c16", "#142036"],
} as const;

export interface ReadPalette {
  dark: boolean;
  section: Color;
  accent: Color;
  warn: Color;
  crit: Color;
  rail: Color;
  ages: Record<"children" | "adults" | "elderly" | "unknown" | "staff", Color>;
}

/** Lit les couleurs de sens là où la maquette est posée (`--sec` dépend du `data-section`). */
export function readPalette(root: HTMLElement): ReadPalette {
  const style = getComputedStyle(root);
  const read = (name: string, fallback: [number, number, number]) => {
    const v = style.getPropertyValue(name).trim().split(/[\s,]+/).map(Number);
    const [r, g, b] = v.length >= 3 && v.slice(0, 3).every(Number.isFinite) ? v : fallback;
    return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  };
  const dark = document.documentElement.classList.contains("dark");
  const section = read("--sec", [11, 122, 75]);
  return {
    dark,
    section,
    accent: read("--serie-accent", [168, 130, 30]),
    warn: read("--serie-tendu", [217, 119, 6]),
    crit: read("--serie-critique", [220, 38, 38]),
    rail: read("--line-strong", dark ? [58, 76, 68] : [197, 206, 200]),
    ages: {
      children: read("--serie-accent", [168, 130, 30]),
      adults: read("--gray-400", [95, 110, 102]),
      elderly: read("--serie-info", [37, 99, 235]),
      unknown: read("--gray-300", [197, 206, 200]),
      staff: section.clone(),
    },
  };
}
