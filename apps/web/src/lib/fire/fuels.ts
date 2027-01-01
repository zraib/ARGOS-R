// ============================================================================
// IRIS — les combustibles d'un feu de forêt (ADR 0102)
//
// Les dix premiers des treize modèles de combustible normalisés (Anderson
// 1982, « Aids to determining fuel models for estimating fire behavior »,
// USDA INT-122 ; les valeurs sont celles d'Albini 1976) : l'herbe, la
// broussaille, le couvert. Les trois derniers décrivent des rémanents de
// coupe et n'ont pas été repris. La description affichée de chacun est
// écrite d'après celle d'Anderson ; aucun n'a été calé sur des relevés de
// végétation marocains.
//
// Un modèle de combustible n'est pas une espèce : c'est un lit de végétation
// morte et vivante, décrit par sa charge par classe de taille, sa finesse, son
// épaisseur et l'humidité au-delà de laquelle il ne brûle plus. Pur.
// ============================================================================

/** Les combustibles proposés, du plus ras au plus chargé. Les clés sont celles du registre des scénarios. */
export const FUEL_KINDS = ["grass", "savanna", "crops", "scrub", "matorral", "maquis", "understory", "litter", "litter_loose", "forest"] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];

/** À quoi un combustible ressemble : l'herbe, la broussaille, le couvert. Sert à grouper la liste. */
export type FuelFamily = "grass" | "shrub" | "timber";

export interface FuelModel {
  /** Numéro du modèle normalisé (1 à 10). */
  number: number;
  family: FuelFamily;
  /** Charges sèches (tonnes courtes par acre, l'unité de la publication) : mort 1 h, 10 h, 100 h, vivant. */
  load: { h1: number; h10: number; h100: number; live: number };
  /** Finesse du combustible mort fin : surface par volume (pied⁻¹). */
  sav1: number;
  /** Épaisseur du lit (pieds). */
  depthFt: number;
  /** Humidité d'extinction du combustible mort (fraction). */
  mxDead: number;
  /**
   * Part du vent à 6 m qui atteint les flammes. Un lit à découvert la tire de
   * son épaisseur (Albini et Baughman 1979) ; sous un couvert, elle est fixée :
   * 0,3 sous un peuplement clair, 0,2 sous un peuplement fermé (Andrews 2012).
   */
  shelter: number | null;
}

/** Finesse des autres classes, communes aux treize modèles (pied⁻¹). */
export const SAV_10H = 109;
export const SAV_100H = 30;
export const SAV_LIVE = 1500;

export const FUEL_MODELS: Readonly<Record<FuelKind, FuelModel>> = {
  // 1 — herbe rase et sèche : parcours, chaumes, steppe.
  grass: { number: 1, family: "grass", load: { h1: 0.74, h10: 0, h100: 0, live: 0 }, sav1: 3500, depthFt: 1, mxDead: 0.12, shelter: null },
  // 2 — herbe sous des arbres ou des broussailles clairsemés : suberaie claire, arganeraie.
  savanna: { number: 2, family: "grass", load: { h1: 2, h10: 1, h100: 0.5, live: 0.5 }, sav1: 3000, depthFt: 1, mxDead: 0.15, shelter: 0.3 },
  // 3 — herbe haute et dense, céréales sur pied.
  crops: { number: 3, family: "grass", load: { h1: 3.01, h10: 0, h100: 0, live: 0 }, sav1: 1500, depthFt: 2.5, mxDead: 0.25, shelter: null },
  // 5 — broussailles basses et vertes, moins d'un mètre.
  scrub: { number: 5, family: "shrub", load: { h1: 1, h10: 0.5, h100: 0, live: 2 }, sav1: 2000, depthFt: 2, mxDead: 0.2, shelter: null },
  // 6 — matorral plus vieux ou plus sec, de 0,6 à 1,2 m.
  matorral: { number: 6, family: "shrub", load: { h1: 1.5, h10: 2.5, h100: 2, live: 0 }, sav1: 1750, depthFt: 2.5, mxDead: 0.25, shelter: null },
  // 4 — maquis haut et dense, plus de deux mètres, jeunes plantations serrées.
  maquis: { number: 4, family: "shrub", load: { h1: 5.01, h10: 4.01, h100: 2, live: 5.01 }, sav1: 2000, depthFt: 6, mxDead: 0.2, shelter: null },
  // 7 — sous-bois très inflammable sous une pinède.
  understory: { number: 7, family: "timber", load: { h1: 1.13, h10: 1.87, h100: 1.5, live: 0.37 }, sav1: 1750, depthFt: 2.5, mxDead: 0.4, shelter: 0.3 },
  // 8 — forêt fermée sans sous-bois, litière compacte : cédraie, chênaie dense.
  litter: { number: 8, family: "timber", load: { h1: 1.5, h10: 1, h100: 2.5, live: 0 }, sav1: 2000, depthFt: 0.2, mxDead: 0.3, shelter: 0.2 },
  // 9 — litière aérée d'aiguilles longues ou de grandes feuilles.
  litter_loose: { number: 9, family: "timber", load: { h1: 2.92, h10: 0.41, h100: 0.15, live: 0 }, sav1: 2500, depthFt: 0.2, mxDead: 0.25, shelter: 0.2 },
  // 10 — forêt chargée de bois mort, avec sous-bois.
  forest: { number: 10, family: "timber", load: { h1: 3.01, h10: 2, h100: 5.01, live: 2 }, sav1: 2000, depthFt: 1, mxDead: 0.25, shelter: 0.2 },
};

/** Les combustibles par famille, dans l'ordre de la liste. */
export const FUELS_BY_FAMILY: readonly { family: FuelFamily; kinds: readonly FuelKind[] }[] = (["grass", "shrub", "timber"] as const).map((family) => ({
  family,
  kinds: FUEL_KINDS.filter((k) => FUEL_MODELS[k].family === family),
}));

/** Le combustible d'une clé, y compris celles d'avant (`shrub`, `conifer`, `broadleaf`, `sparse`) ; `null` si elle ne dit rien. */
export function fuelOf(key: unknown): FuelKind | null {
  if (typeof key !== "string") return null;
  if ((FUEL_KINDS as readonly string[]).includes(key)) return key as FuelKind;
  const old: Record<string, FuelKind> = { shrub: "matorral", conifer: "understory", broadleaf: "litter_loose", sparse: "scrub" };
  return old[key] ?? null;
}
