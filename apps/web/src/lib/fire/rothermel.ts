// ============================================================================
// IRIS — le modèle de Rothermel : à quelle vitesse un feu de surface avance
//
// Le modèle de propagation de Rothermel (1972, USDA INT-115), avec les
// retouches d'Albini (1976), tel que l'emploient les outils de prévision du
// comportement du feu. Les équations et leurs constantes sont celles
// récapitulées par Andrews (2018, USDA RMRS-GTR-371).
//
// Le lit de combustible donne une vitesse sans vent ni pente ; le vent à
// hauteur de flamme et la pente la multiplient. De la vitesse se tirent la
// puissance du front (Byram 1959) et la longueur de flamme, qui disent ce que
// les secours peuvent encore attaquer (Andrews et Rothermel 1982).
//
// Les calculs se font dans les unités de la publication (pieds, livres, Btu,
// minutes) : ce sont celles des constantes. Les entrées et les sorties de ce
// module sont métriques. Pur.
// ============================================================================

import { FUEL_MODELS, SAV_100H, SAV_10H, SAV_LIVE, type FuelKind, type FuelModel } from "@/lib/fire/fuels";

const FT = 0.3048;
/** Tonnes courtes par acre → livres par pied carré. */
const TON_ACRE = 2000 / 43560;
/** Masse volumique des particules (lb/pied³), teneurs minérales totale et efficace, pouvoir calorifique (Btu/lb). */
const RHO_P = 32;
const S_T = 0.0555;
const S_E = 0.01;
const HEAT = 8000;

/** L'humidité du combustible, en fractions de la masse sèche. */
export interface FuelMoisture {
  h1: number;
  h10: number;
  h100: number;
  live: number;
}

interface FuelClass {
  w0: number;
  sav: number;
  /** Part de la surface de sa catégorie. */
  f: number;
  /** Part de la charge nette de sa catégorie (Albini 1976). */
  g: number;
  /** Nombre de chauffage efficace : exp(−138/σ). */
  eps: number;
}

/** Ce qui ne dépend que du combustible. */
export interface FuelBed {
  model: FuelModel;
  dead: FuelClass[];
  live: FuelClass[];
  /** Part de la surface portée par le mort, par le vivant. */
  fDead: number;
  fLive: number;
  /** Finesse caractéristique du lit (pied⁻¹), compacité, et rapport à la compacité optimale. */
  sigma: number;
  beta: number;
  ratio: number;
  /** Masse volumique du lit (lb/pied³). */
  rhoB: number;
  /** Vitesse de réaction (min⁻¹) et part du flux qui se propage. */
  gamma: number;
  xi: number;
  /** Les trois constantes du facteur de vent. */
  C: number;
  B: number;
  E: number;
  /** Le facteur de pente vaut `slopeK · tan²(pente)`. */
  slopeK: number;
  /** Temps de séjour de la flamme (min). */
  residenceMin: number;
}

/** La classe de taille d'une finesse : deux classes voisines se partagent leur charge nette. */
function subclass(sav: number): number {
  return sav >= 1200 ? 0 : sav >= 192 ? 1 : sav >= 96 ? 2 : sav >= 48 ? 3 : sav >= 16 ? 4 : 5;
}

function category(parts: { w0: number; sav: number }[]): { classes: FuelClass[]; area: number } {
  const kept = parts.filter((p) => p.w0 > 0);
  const area = kept.reduce((s, p) => s + (p.sav * p.w0) / RHO_P, 0);
  const classes = kept.map((p) => ({ ...p, f: area > 0 ? (p.sav * p.w0) / RHO_P / area : 0, g: 0, eps: Math.exp(-138 / p.sav) }));
  for (const c of classes) c.g = subclass(c.sav) === 5 ? 0 : classes.filter((o) => subclass(o.sav) === subclass(c.sav)).reduce((s, o) => s + o.f, 0);
  return { classes, area };
}

const beds = new Map<FuelKind, FuelBed>();

/** Le lit d'un combustible, calculé une fois. */
export function fuelBed(kind: FuelKind): FuelBed {
  const known = beds.get(kind);
  if (known) return known;
  const model = FUEL_MODELS[kind];
  const d = category([
    { w0: model.load.h1 * TON_ACRE, sav: model.sav1 },
    { w0: model.load.h10 * TON_ACRE, sav: SAV_10H },
    { w0: model.load.h100 * TON_ACRE, sav: SAV_100H },
  ]);
  const l = category([{ w0: model.load.live * TON_ACRE, sav: SAV_LIVE }]);
  const total = d.area + l.area;
  const fDead = d.area / total;
  const fLive = l.area / total;
  const sigma = fDead * d.classes.reduce((s, c) => s + c.f * c.sav, 0) + fLive * l.classes.reduce((s, c) => s + c.f * c.sav, 0);
  const rhoB = [...d.classes, ...l.classes].reduce((s, c) => s + c.w0, 0) / model.depthFt;
  const beta = rhoB / RHO_P;
  const ratio = beta / (3.348 * Math.pow(sigma, -0.8189));
  const s15 = Math.pow(sigma, 1.5);
  const A = 133 * Math.pow(sigma, -0.7913);
  const bed: FuelBed = {
    model,
    dead: d.classes,
    live: l.classes,
    fDead,
    fLive,
    sigma,
    beta,
    ratio,
    rhoB,
    gamma: (s15 / (495 + 0.0594 * s15)) * Math.pow(ratio, A) * Math.exp(A * (1 - ratio)),
    xi: Math.exp((0.792 + 0.681 * Math.sqrt(sigma)) * (beta + 0.1)) / (192 + 0.2595 * sigma),
    C: 7.47 * Math.exp(-0.133 * Math.pow(sigma, 0.55)),
    B: 0.02526 * Math.pow(sigma, 0.54),
    E: 0.715 * Math.exp(-3.59e-4 * sigma),
    slopeK: 5.275 * Math.pow(beta, -0.3),
    residenceMin: 384 / sigma,
  };
  beds.set(kind, bed);
  return bed;
}

/** L'amortissement par l'humidité : 1 à sec, 0 à l'humidité d'extinction. */
function damping(moisture: number, extinction: number): number {
  // À l'humidité d'extinction et au-delà, rien : le polynôme y laisserait un reste d'arrondi qui ferait « brûler » un lit éteint.
  if (!(extinction > 0) || moisture >= extinction) return 0;
  const r = moisture / extinction;
  return Math.max(0, 1 - 2.59 * r + 5.11 * r * r - 3.52 * r * r * r);
}

/** Ce qu'un lit donne à une humidité : sa vitesse sans vent ni pente et la chaleur qu'il dégage. */
export interface Burning {
  /** Vitesse sans vent ni pente (m/min) ; 0 : trop humide pour brûler. */
  r0: number;
  /** Intensité de réaction (kW/m²). */
  reactionKw: number;
  /** Chaleur dégagée par unité de surface (kJ/m²). */
  heatKj: number;
  /** Humidité d'extinction du vivant (fraction), telle que le mort fin la fixe. */
  mxLive: number;
}

export function burning(bed: FuelBed, m: FuelMoisture): Burning {
  const deadM = [m.h1, m.h10, m.h100];
  // Les classes absentes d'un modèle ont été retirées : on retrouve l'humidité de chacune par sa finesse.
  const of = (c: FuelClass) => (c.sav === SAV_10H ? deadM[1] : c.sav === SAV_100H ? deadM[2] : deadM[0]);
  const mDead = bed.dead.reduce((s, c) => s + c.f * of(c), 0);
  const wnDead = bed.dead.reduce((s, c) => s + c.g * c.w0 * (1 - S_T), 0);
  const wnLive = bed.live.reduce((s, c) => s + c.g * c.w0 * (1 - S_T), 0);
  const mxDead = bed.model.mxDead;

  // Le vivant ne brûle que si le mort fin le porte à l'allumage : son humidité d'extinction en dépend (Albini 1976).
  let mxLive = mxDead;
  if (bed.live.length > 0) {
    const fine = bed.dead.reduce((s, c) => s + c.w0 * c.eps, 0);
    const fineM = fine > 0 ? bed.dead.reduce((s, c) => s + of(c) * c.w0 * c.eps, 0) / fine : 0;
    const W = fine / bed.live.reduce((s, c) => s + c.w0 * Math.exp(-500 / c.sav), 0);
    mxLive = Math.max(mxDead, 2.9 * W * (1 - fineM / mxDead) - 0.226);
  }

  const etaS = Math.min(1, 0.174 * Math.pow(S_E, -0.19));
  const iR = bed.gamma * HEAT * etaS * (wnDead * damping(mDead, mxDead) + wnLive * damping(m.live, mxLive));
  const sink =
    bed.rhoB *
    (bed.fDead * bed.dead.reduce((s, c) => s + c.f * c.eps * (250 + 1116 * of(c)), 0) + bed.fLive * bed.live.reduce((s, c) => s + c.f * c.eps * (250 + 1116 * m.live), 0));
  const r0Ft = sink > 0 ? (iR * bed.xi) / sink : 0;
  return {
    r0: r0Ft * FT,
    // Btu/pied²/min → kW/m².
    reactionKw: (iR * 1.05506) / (60 * FT * FT),
    // Btu/pied² → kJ/m².
    heatKj: (iR * bed.residenceMin * 1.05506) / (FT * FT),
    mxLive,
  };
}

/** Le facteur de vent pour un vent à hauteur de flamme (m/min). */
export function windFactor(bed: FuelBed, midflameMMin: number): number {
  const u = Math.max(0, midflameMMin) / FT;
  return u > 0 ? bed.C * Math.pow(u, bed.B) * Math.pow(bed.ratio, -bed.E) : 0;
}

/** Le vent à hauteur de flamme (m/min) qui donnerait ce facteur : le « vent efficace » d'un feu poussé aussi par la pente. */
export function windOfFactor(bed: FuelBed, phi: number): number {
  return phi > 0 ? Math.pow((phi * Math.pow(bed.ratio, bed.E)) / bed.C, 1 / bed.B) * FT : 0;
}

/** Le facteur de pente, pour une pente donnée par sa tangente. */
export function slopeFactor(bed: FuelBed, tan: number): number {
  return bed.slopeK * tan * tan;
}

/**
 * La part du vent à 6 m qui atteint les flammes. À découvert, elle vient de
 * l'épaisseur du lit (Albini et Baughman 1979) ; sous un couvert, du modèle.
 */
export function windAdjustment(model: FuelModel): number {
  if (model.shelter !== null) return model.shelter;
  const h = model.depthFt;
  return 1.83 / Math.log((20 + 0.36 * h) / (0.13 * h));
}

/**
 * Le vent à hauteur de flamme (m/min) pour un vent météo, mesuré à 10 m en
 * terrain dégagé (km/h). Le vent de référence des modèles de feu est pris à
 * 20 pieds : il vaut le vent à 10 m divisé par 1,15 (Andrews 2012).
 */
export function midflameWind(model: FuelModel, windKmh: number): number {
  return ((Math.max(0, windKmh) * 1000) / 60 / 1.15) * windAdjustment(model);
}

/**
 * L'allongement de l'ellipse du feu pour un vent efficace à hauteur de flamme
 * (m/min) : 1 + 0,25 par mille à l'heure (Anderson 1983, tel que l'emploient
 * les outils de prévision).
 */
export function lengthToBreadth(effectiveMMin: number): number {
  return 1 + 0.25 * ((Math.max(0, effectiveMMin) * 60) / 1609.344);
}

/** L'excentricité de l'ellipse d'un allongement. */
export function eccentricity(lb: number): number {
  return lb > 1 ? Math.sqrt(lb * lb - 1) / lb : 0;
}

/** Puissance du front (kW/m) d'un feu qui avance à cette vitesse (m/min) : chaleur par surface × vitesse (Byram 1959). */
export function firelineIntensity(heatKj: number, rosMMin: number): number {
  return (heatKj * rosMMin) / 60;
}

/** Longueur de flamme (m) d'une puissance de front (kW/m) : Byram 1959. */
export function flameLength(intensityKw: number): number {
  return intensityKw > 0 ? 0.0775 * Math.pow(intensityKw, 0.46) : 0;
}

/**
 * Ce que les secours peuvent encore faire, selon la longueur de flamme
 * (Andrews et Rothermel 1982) : 1, attaque directe à pied, à l'outil (moins de
 * 1,2 m) ; 2, trop chaud pour l'attaque à pied, engins et lances (1,2 à 2,4 m) ;
 * 3, le front ne se tient plus de face, moyens aériens et attaque de flanc
 * (2,4 à 3,4 m) ; 4, hors de portée, passage en cimes et sautes probables.
 */
export type FlameClass = 1 | 2 | 3 | 4;
export const FLAME_CLASS_M: readonly [number, number, number] = [1.2, 2.4, 3.4];

export function flameClass(flameM: number): FlameClass {
  return flameM < FLAME_CLASS_M[0] ? 1 : flameM < FLAME_CLASS_M[1] ? 2 : flameM < FLAME_CLASS_M[2] ? 3 : 4;
}

/**
 * L'humidité d'équilibre (%) d'un combustible mort fin à cette température
 * (°C) et cette humidité de l'air (%) : les équations de Simard (1968), celles
 * du système américain d'indice de danger.
 */
export function equilibriumMoisture(tempC: number, humidityPct: number): number {
  const t = tempC * 1.8 + 32;
  const h = Math.min(100, Math.max(0, humidityPct));
  if (h < 10) return 0.03229 + 0.281073 * h - 0.000578 * h * t;
  if (h < 50) return 2.22749 + 0.160107 * h - 0.01478 * t;
  return 21.0606 + 0.005565 * h * h - 0.00035 * h * t - 0.483199 * h;
}

/**
 * L'humidité des trois classes de combustible mort pour un air donné : le fin
 * suit l'équilibre (× 1,03), les brindilles et les branches un et deux points
 * au-dessus, l'écart des scénarios d'humidité normalisés (Scott et Burgan 2005).
 */
export function deadMoisture(tempC: number, humidityPct: number): { h1: number; h10: number; h100: number } {
  const h1 = Math.max(0.02, (1.03 * equilibriumMoisture(tempC, humidityPct)) / 100);
  return { h1, h10: h1 + 0.01, h100: h1 + 0.02 };
}
