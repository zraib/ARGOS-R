// ============================================================================
// ARGOS — géographie de référence : régions, provinces, villes, et le point
//
// UN SEUL ENDROIT pour la cascade région → province → ville et pour la lecture
// inverse d'un point (« ce point est dans quelle province, près de quelle
// ville ? »). Le wizard d'incident, les modales d'unité, d'hôpital et d'abri et
// le rattachement des comptes lisent tous ici. Avant, chaque écran refaisait
// ses filtres, et deux d'entre eux filtraient les villes par RÉGION là où il
// fallait la province.
//
// Les données viennent de l'API (`/reference`) via le magasin ; ce module ne
// porte aucune liste, seulement les règles.
// ============================================================================

import { svgToLL } from "@/lib/helpers";
import type { City, Province } from "@/lib/types";

/** Les régions, dérivées des provinces — dans l'ordre du référentiel (trié). */
export function regionsOf(provinces: readonly Province[]): string[] {
  return [...new Set(provinces.map((p) => p.region))].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Les provinces d'une région ; toutes si aucune région n'est choisie. */
export function provincesOf(provinces: readonly Province[], region: string | undefined): Province[] {
  return region ? provinces.filter((p) => p.region === region) : [...provinces];
}

/**
 * Les villes d'une province — de la PROVINCE, pas de sa région. Sans province
 * choisie mais avec une région, celles de la région ; sinon toutes.
 */
export function citiesOf(cities: readonly City[], province: string | undefined, region?: string): City[] {
  if (province) return cities.filter((c) => c.province === province);
  if (region) return cities.filter((c) => c.region === region);
  return [...cities];
}

/** Coordonnées d'une province : son chef-lieu, sinon la conversion SVG. */
export function provinceLL(p: Province): [number, number] {
  return p.ll ?? svgToLL(p.x, p.y);
}

/** Distance en km entre deux points [lng, lat] (équirectangulaire — suffisant au pays). */
export function distKm(a: [number, number], b: [number, number]): number {
  const dLat = (a[1] - b[1]) * 111;
  const dLng = (a[0] - b[0]) * 111 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.round(Math.sqrt(dLat * dLat + dLng * dLng));
}

function nearest<T>(items: readonly T[], at: (x: T) => [number, number], ll: [number, number]): T | undefined {
  let best: T | undefined;
  let bestD = Infinity;
  for (const it of items) {
    const p = at(it);
    const d = (p[0] - ll[0]) ** 2 + (p[1] - ll[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  return best;
}

/** Province la plus proche d'un point (par son chef-lieu). */
export function nearestProvince(ll: [number, number], provinces: readonly Province[]): Province | undefined {
  return nearest(provinces, provinceLL, ll);
}

/**
 * Ville la plus proche d'un point, dans un rayon donné. Au-delà, aucune : un
 * point en plein Atlas n'est « près » d'aucune ville, et l'inscrire quand même
 * inventerait une localité.
 */
export function nearestCity(ll: [number, number], cities: readonly City[], maxKm = 25): City | undefined {
  const c = nearest(cities, (x) => x.ll, ll);
  return c && distKm(c.ll, ll) <= maxKm ? c : undefined;
}

/** Ce qu'un point dit de lui-même : sa province (donc sa région) et, s'il y en a une assez près, sa ville. */
export interface ResolvedPlace {
  region: string | undefined;
  province: string | undefined;
  city: string | undefined;
}

export function resolvePoint(ll: [number, number], provinces: readonly City[] | readonly Province[] | { provinces: readonly Province[]; cities: readonly City[] }, cities?: readonly City[]): ResolvedPlace {
  const ctx = "provinces" in provinces ? provinces : { provinces: provinces as readonly Province[], cities: cities ?? [] };
  const city = nearestCity(ll, ctx.cities);
  // La ville, quand il y en a une, fait foi pour la province : elle est
  // rattachée administrativement, là où le chef-lieu le plus proche peut être
  // celui de la province voisine. Si son rattachement manque au référentiel,
  // le chef-lieu le plus proche reprend la main.
  const province = (city && ctx.provinces.find((p) => p.v === city.province)) ?? nearestProvince(ll, ctx.provinces);
  return { region: province?.region ?? city?.region, province: province?.v, city: city?.v };
}

/** Distance en km sans arrondi (`distKm` arrondit à l'entier : trop grossier à 2 ou 3 km). */
export function distKmExact(a: [number, number], b: [number, number]): number {
  const dLat = (a[1] - b[1]) * 111.32;
  const dLng = (a[0] - b[0]) * 111.32 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

/** Le point à `km` kilomètres de `from`, dans la direction de `towards`. */
export function pointTowards(from: [number, number], towards: [number, number], km: number): [number, number] {
  const kx = 111.32 * Math.cos((from[1] * Math.PI) / 180);
  const dx = (towards[0] - from[0]) * kx;
  const dy = (towards[1] - from[1]) * 111.32;
  const d = Math.hypot(dx, dy) || 1;
  const r = (v: number) => Math.round(v * 1e6) / 1e6;
  return [r(from[0] + ((dx / d) * km) / kx), r(from[1] + ((dy / d) * km) / 111.32)];
}

/** Ce que la proposition dit d'elle-même : le point, sa distance au centre, et la localité vers laquelle elle penche. */
export interface NearbyProposal {
  ll: [number, number];
  km: number;
  towards?: string;
}

/**
 * Un emplacement proche d'un incident, sans être dessus (ADR 0035) : une
 * morgue mobile s'installe à 2 ou 3 km du sinistre, hors de la zone touchée,
 * du côté de la localité la plus proche — là où mènent les routes. Une
 * commune déjà entre `minKm` et `maxKm` est prise telle quelle ; sinon le
 * point est posé à `targetKm` dans sa direction. Sans localité à moins de
 * 40 km, vers le chef-lieu de province le plus proche ; sans rien, au nord.
 * C'est une proposition : l'opérateur la déplace sur la carte.
 *
 * `placesFrom` écarte les localités plus proches que lui (0,5 km par défaut :
 * la localité frappée elle-même). Un abri (ADR 0036) en demande 3 : il
 * s'installe dans la localité voisine, hors de la zone touchée, pas dans
 * celle qui vient d'être frappée.
 */
export function proposeNear(
  center: [number, number],
  ref: { cities: readonly City[]; provinces: readonly Province[] },
  opts: { minKm?: number; maxKm?: number; targetKm?: number; placesFrom?: number } = {},
): NearbyProposal {
  const minKm = opts.minKm ?? 2;
  const maxKm = opts.maxKm ?? 3;
  const target = opts.targetKm ?? (minKm + maxKm) / 2;
  const from = opts.placesFrom ?? 0.5;
  // La localité frappée elle-même (à quelques centaines de mètres) ne compte pas : on s'en écarte.
  let best: { name: string; ll: [number, number]; d: number } | undefined;
  for (const c of ref.cities) {
    const d = distKmExact(center, c.ll);
    if (d < from || d > 40) continue;
    if (!best || d < best.d) best = { name: c.v.replace(/\s*\([^)]*\)\s*$/, ""), ll: c.ll, d };
  }
  if (best && best.d >= minKm && best.d <= maxKm) return { ll: best.ll, km: Math.round(best.d * 10) / 10, towards: best.name };
  if (best) return { ll: pointTowards(center, best.ll, target), km: target, towards: best.name };
  const province = ref.provinces.length ? nearestProvince(center, ref.provinces) : undefined;
  const far = province ? provinceLL(province) : undefined;
  if (far && distKmExact(center, far) > 0.5) return { ll: pointTowards(center, far, target), km: target, towards: province?.v };
  return { ll: pointTowards(center, [center[0], center[1] + 1], target), km: target };
}
