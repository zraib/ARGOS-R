// ============================================================================
// IRIS — le plan composé d'un abri (ADR 0054)
//
// Un responsable pose lui-même les composants de son site : blocs de tentes,
// bâtiments en dur, latrines, points d'eau, services, voirie. Le plan est une
// liste de COMPOSANTS en mètres : l'origine est au centre du terrain, x va
// vers l'est, z vers le sud. Le poste web les dessine à plat et en 3D ; le
// serveur garde la liste et en DÉDUIT le type et la capacité de l'abri. Un
// abri composé n'a donc qu'un chiffre de places : la somme de ce qui est posé.
//
// Module PUR (aucune dépendance) : le poste web teste sa propre lecture des
// composants contre celle-ci.
// ============================================================================

export const SHELTER_PARTS = [
  "tents", "wing", "dorm", "hall",
  "reception", "medical", "kitchen", "store", "children",
  "water", "toilets", "parking",
  "mast", "road", "pitch", "tree",
] as const;
export type ShelterPartType = (typeof SHELTER_PARTS)[number];

export interface ShelterPart {
  /** Repère du composant dans ce plan (« p12 »). */
  id: string;
  type: ShelterPartType;
  /** Centre, en mètres depuis le centre du terrain : x vers l'est, z vers le sud. */
  x: number;
  z: number;
  /** Rotation en degrés, par pas de 15 ; à 0 la façade regarde le sud, à 90 l'est. */
  rot: number;
  /** Tentes du bloc, cabines, véhicules. */
  count?: number;
  /** Bloc de tentes : personnes par tente. */
  perTent?: number;
  /** Bloc de tentes : une rangée, ou deux face à face. */
  rows?: number;
  /** Bâtiment : salles par niveau, niveaux. */
  rooms?: number;
  levels?: number;
  /** Bâtiment ou grande salle : places. */
  beds?: number;
  /** Point d'eau : réservoirs, volume de chacun en m³, robinets. */
  tanks?: number;
  tankM3?: number;
  taps?: number;
  /** Voie : longueur et largeur. */
  w?: number;
  d?: number;
}

/** Ce qu'un poste envoie. */
export interface ShelterLayoutInput {
  /** Le terrain clos, en mètres : d'est en ouest, du nord au sud. */
  w: number;
  d: number;
  /** Le portail, sur le côté sud. */
  gateX: number;
  parts: ShelterPart[];
}

/** Le plan tel qu'il est gardé, avec qui l'a composé et quand. */
export interface ShelterLayout extends ShelterLayoutInput {
  at: string;
  by: string;
}

export type ShelterPartParam = "count" | "perTent" | "rows" | "rooms" | "levels" | "beds" | "tanks" | "tankM3" | "taps" | "w" | "d";

/** Pour chaque composant, ses réglages : minimum, maximum, valeur de départ. */
export const PART_PARAMS: Record<ShelterPartType, Partial<Record<ShelterPartParam, readonly [min: number, max: number, start: number]>>> = {
  tents: { count: [1, 60, 16], perTent: [1, 100, 6], rows: [1, 2, 2] },
  wing: { rooms: [1, 15, 5], levels: [1, 4, 1], beds: [1, 1500, 80] },
  dorm: { rooms: [1, 10, 4], levels: [1, 4, 1], beds: [1, 1500, 96] },
  hall: { beds: [1, 480, 120] },
  reception: {},
  medical: {},
  kitchen: {},
  store: {},
  children: {},
  water: { tanks: [0, 8, 2], tankM3: [5, 45, 5], taps: [0, 24, 2] },
  toilets: { count: [1, 20, 8] },
  parking: { count: [1, 12, 4] },
  mast: {},
  road: { w: [2, 600, 30], d: [1, 12, 4] },
  pitch: {},
  tree: {},
};

export const LAYOUT_LIMITS = { parts: 600, tents: 1200, beds: 7200, siteMin: 20, siteMax: 600 } as const;
/** Les contenances de réservoir que le plan connaît, en m³. */
export const TANK_SIZES = [5, 45] as const;

const HARD: readonly ShelterPartType[] = ["wing", "dorm", "hall"];
const round1 = (v: number) => Math.round(v * 10) / 10 || 0;

export interface LayoutTypology {
  kind: "tentes" | "dur" | "hybride";
  capacity: number;
  /** Places sous un toit en dur, 0 pour un camp. */
  hardCapacity: number;
  /** Tentes posées, 0 pour un bâtiment. */
  tents: number;
  /** Personnes par tente, quand toutes les tentes du plan sont les mêmes. */
  perTent?: number;
  /** La nature que disent les bâtiments posés, à défaut de celle de la fiche. */
  building?: "dedie" | "ecole" | "autre";
}

/** Le type et la capacité d'un abri, lus de ses composants ; `null` si le plan n'offre aucune place. */
export function layoutTypology(parts: readonly ShelterPart[]): LayoutTypology | null {
  const camps = parts.filter((p) => p.type === "tents");
  const hard = parts.filter((p) => HARD.includes(p.type));
  const tents = camps.reduce((s, p) => s + (p.count ?? 0), 0);
  const under = camps.reduce((s, p) => s + (p.count ?? 0) * (p.perTent ?? 0), 0);
  const hardCapacity = hard.reduce((s, p) => s + (p.beds ?? 0), 0);
  if (under + hardCapacity <= 0) return null;
  const sizes = new Set(camps.map((p) => p.perTent));
  const first = hard[0]?.type;
  return {
    kind: under > 0 && hardCapacity > 0 ? "hybride" : under > 0 ? "tentes" : "dur",
    capacity: under + hardCapacity,
    hardCapacity,
    tents,
    ...(sizes.size === 1 ? { perTent: camps[0].perTent } : {}),
    ...(first ? { building: first === "wing" ? "ecole" : first === "dorm" ? "dedie" : "autre" } : {}),
  };
}

/**
 * Vérifie un plan et le range : chaque composant garde ses seuls réglages,
 * arrondis, complétés. Ou dit POURQUOI il ne tient pas, en français prêt à
 * remonter à l'écran. Ce que le serveur ne juge pas : deux composants qui se
 * recouvrent, une latrine trop loin. L'écran le montre à qui compose.
 */
export function readLayout(input: ShelterLayoutInput): { ok: true; value: ShelterLayoutInput } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const L = LAYOUT_LIMITS;
  const [w, d] = [round1(input.w), round1(input.d)];
  if (!(w >= L.siteMin && w <= L.siteMax && d >= L.siteMin && d <= L.siteMax)) return no(`Le terrain doit mesurer entre ${L.siteMin} et ${L.siteMax} m de côté.`);
  const gateX = round1(input.gateX);
  if (!(Math.abs(gateX) <= w / 2 - 3)) return no("Le portail doit se trouver sur le côté sud du terrain.");
  if (input.parts.length > L.parts) return no(`Un plan compte ${L.parts} composants au plus.`);
  const seen = new Set<string>();
  const parts: ShelterPart[] = [];
  for (const p of input.parts) {
    if (!p.id || seen.has(p.id)) return no(`Le composant ${p.id || "sans repère"} figure deux fois dans le plan.`);
    seen.add(p.id);
    const known = PART_PARAMS[p.type];
    if (!known) return no(`Composant inconnu : ${String(p.type)}.`);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.abs(p.x) > w / 2 || Math.abs(p.z) > d / 2) return no(`Le composant ${p.id} est hors du terrain.`);
    if (!Number.isInteger(p.rot / 15)) return no(`Le composant ${p.id} se tourne par pas de 15 degrés.`);
    const out: ShelterPart = { id: p.id, type: p.type, x: round1(p.x), z: round1(p.z), rot: ((p.rot % 360) + 360) % 360 };
    for (const [key, [min, max, start]] of Object.entries(known) as [ShelterPartParam, readonly [number, number, number]][]) {
      const v = p[key] ?? start;
      const whole = key !== "w" && key !== "d";
      if (!(v >= min && v <= max) || (whole && !Number.isInteger(v))) return no(`Le composant ${p.id} a un réglage hors limites : ${min} à ${max}.`);
      out[key] = whole ? v : round1(v);
    }
    if (p.type === "water") {
      if (!(TANK_SIZES as readonly number[]).includes(out.tankM3 ?? 0)) return no(`Un réservoir contient ${TANK_SIZES.join(" ou ")} m³.`);
      if (!out.tanks && !out.taps) return no("Un point d'eau a au moins un réservoir ou un robinet.");
    }
    parts.push(out);
  }
  const typo = layoutTypology(parts);
  if (!typo) return no("Le plan n'offre aucune place : posez au moins une tente ou un bâtiment.");
  if (typo.tents > L.tents) return no(`Un plan compte ${L.tents} tentes au plus.`);
  if (typo.capacity > L.beds) return no(`Un plan offre ${L.beds} places au plus.`);
  return { ok: true, value: { w, d, gateX, parts } };
}
