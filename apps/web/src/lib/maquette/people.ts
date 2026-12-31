// Les hébergés d'un abri : qui dort où (réparti par le calcul), et les
// silhouettes posées dans le site. Une silhouette vaut une personne, sauf sur
// un très grand site où elle en vaut plusieurs — la légende le dit alors.

import { shelterCensus } from "@/lib/entites";
import { DRAW_LIMITS } from "./norms";
import { toSite } from "./geometry";
import type { Figure, PersonKind, Place, PlaceGroup, Rect, ShelterConfig } from "./types";

/**
 * Remplit les cellules dans l'ordre du plan : la fiche donne un total, pas une
 * liste de chambrées. Rend le nombre d'hébergés restés sans place.
 */
export function fillPlaces(places: Place[], groups: PlaceGroup[], occupants: number): number {
  let left = Math.max(0, occupants);
  for (const p of places) {
    p.used = Math.min(p.beds, left);
    left -= p.used;
    groups[p.group].used += p.used;
  }
  return left;
}

export function placeFigures(c: ShelterConfig, places: readonly Place[], walk: readonly Rect[], court: Rect, rnd: () => number): { figures: Figure[]; perFigure: number } {
  const census = shelterCensus(c);
  const staff = Math.max(0, c.staff);
  const total = census.children + census.adults + census.elderly + census.unknown + staff;
  const perFigure = Math.max(1, Math.ceil(total / DRAW_LIMITS.figures));
  const pool: PersonKind[] = [];
  for (const kind of ["children", "adults", "elderly", "unknown"] as const) for (let i = 0; i < Math.round(census[kind] / perFigure); i++) pool.push(kind);
  // Mélange de Fisher-Yates : les âges ne se rangent pas par blocs.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const lived = places.filter((p) => p.used > 0);
  const zones = (walk.length > 0 ? walk : [court]).map((r) => ({ r, area: Math.max(1, r.w * r.d) }));
  const areaAll = zones.reduce((s, z) => s + z.area, 0);
  const pickZone = () => {
    let t = rnd() * areaAll;
    for (const z of zones) if ((t -= z.area) <= 0) return z.r;
    return zones[zones.length - 1].r;
  };
  const figures: Figure[] = [];

  // Dedans : un peu plus de la moitié, chacun près de sa place.
  const inside = lived.length > 0 ? Math.round(pool.length * 0.55) : 0;
  for (let i = 0; i < inside; i++) {
    const p = lived[Math.floor((i / inside) * lived.length)];
    const at = toSite(p, (rnd() - 0.5) * (p.w - 1.4) * 0.5, (rnd() - 0.4) * (p.d - 1.4) * 0.8);
    figures.push({ ...at, rot: rnd() * Math.PI * 2, level: p.level, kind: pool[i], inside: true, tent: p.kind === "tent" });
  }
  // Dehors : par petits groupes, dans les allées, sur la place, dans la cour.
  let i = inside;
  while (i < pool.length) {
    const zone = pickZone();
    const size = Math.min(pool.length - i, 1 + Math.floor(rnd() * 4));
    const lx = (rnd() - 0.5) * Math.max(0.5, zone.w - 3);
    const lz = (rnd() - 0.5) * Math.max(0.5, zone.d - 2);
    const turn = rnd() * Math.PI * 2;
    for (let k = 0; k < size; k++, i++) {
      const a = turn + (k / size) * Math.PI * 2;
      const r = size === 1 ? 0 : 0.55 + rnd() * 0.25;
      const at = toSite(zone, lx + Math.cos(a) * r, lz + Math.sin(a) * r);
      // Un groupe se regarde ; une personne seule marche où elle veut.
      figures.push({ ...at, rot: size === 1 ? turn : Math.atan2(-Math.cos(a), -Math.sin(a)), level: 0, kind: pool[i], inside: false, tent: false });
    }
  }
  // Les encadrants : au portail et dans les allées.
  const crew = Math.round(staff / perFigure);
  for (let k = 0; k < crew; k++) {
    const zone = k % 3 === 0 ? court : pickZone();
    const at = toSite(zone, (rnd() - 0.5) * Math.max(0.5, zone.w - 3), (rnd() - 0.5) * Math.max(0.5, zone.d - 1.5));
    figures.push({ ...at, rot: rnd() * Math.PI * 2, level: 0, kind: "staff", inside: false, tent: false });
  }
  return { figures, perFigure };
}
