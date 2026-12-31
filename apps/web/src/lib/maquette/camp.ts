// ============================================================================
// IRIS — le plan d'un camp de tentes
//
// Le gabarit d'une tente suit le nombre de personnes qu'elle loge (3,5 m² par
// personne). Les tentes se rangent par îlots d'environ 80 personnes, deux rangs
// face à face sur une allée ; une place commune coupe le camp dès trois rangs
// d'îlots ; les latrines sont au bout extérieur de chaque îlot ; l'accueil et
// les services tiennent le front sud, près du portail.
// ============================================================================

import { DRAW_LIMITS, SITE_NORMS } from "./norms";
import { bands, clamp, letters, round1, toSite, two } from "./geometry";
import { TOILET_DEPTH, commonBlocks, placeRow, rowLength, toiletBlockLength, waterBlock, type ServiceBlock } from "./services";
import type { Place, PlaceGroup, Rect, ServiceUnit, ShelterConfig, SiteSizing, TentModel } from "./types";

export function tentModel(perTent: number): TentModel {
  const p = Math.max(1, Math.round(perTent));
  const area = Math.max(8, p * SITE_NORMS.coveredM2PerPerson);
  const size = (w: number) => ({ w, d: round1(clamp(area / w, w === 4 ? 3.4 : 5, 48)) });
  const s =
    p <= 8
      ? { form: "family" as const, ...size(4), wall: 1.05, ridge: 2.5 }
      : p <= 24
        ? { form: "collective" as const, ...size(6), wall: 1.7, ridge: 3.1 }
        : { form: "marquee" as const, ...size(clamp(area / 48, 10, 20)), wall: 2.4, ridge: 4.6 };
  return { ...s, areaM2: round1(s.w * s.d) };
}

/** Tentes par îlot : 16 familles, ou de quoi loger environ 80 personnes ; toujours un nombre pair. */
export function tentsPerSector(perTent: number): number {
  const wanted = Math.min(SITE_NORMS.communityTents, SITE_NORMS.communityPeople / Math.max(1, perTent));
  return clamp(2 * Math.round(wanted / 2), 2, SITE_NORMS.communityTents);
}

export const TENT_SPACING = { family: { gap: 2.4, lane: 6 }, collective: { gap: 3, lane: 7 }, marquee: { gap: 4.5, lane: 10 } } as const;
/** Entre deux colonnes d'îlots : la rue, et le bloc de latrines qui la borde. */
const STREET = 13;
/** Entre deux rangs d'îlots dos à dos. */
const BACK = 5;
const PLAZA = 19;
const FRONT = 27;
const MARGIN = 6;

export interface CampPlan {
  site: { w: number; d: number };
  tent: TentModel;
  /** Les tentes de l'abri, dessinées ou non. */
  wanted: number;
  places: Place[];
  groups: PlaceGroup[];
  services: ServiceUnit[];
  masts: { x: number; z: number }[];
  roads: Rect[];
  /** Où l'on marche : allées, place, parvis. */
  walk: Rect[];
  /** Où planter un arbre à l'intérieur de l'enceinte. */
  shade: { x: number; z: number }[];
}

/**
 * `bare` : le camp d'un abri hybride (ADR 0054). Les services communs sont près
 * du bâtiment ; restent ici les latrines de ceux qui y dorment.
 */
export function planCamp(c: ShelterConfig, sizing: SiteSizing, bare = false): CampPlan {
  const perTent = Math.max(1, Math.round(c.perTent ?? 5));
  const wanted = Math.max(1, Math.round(c.tents ?? c.capacity / perTent));
  const tents = Math.min(wanted, DRAW_LIMITS.tents, Math.max(1, Math.floor(DRAW_LIMITS.beds / perTent)));
  const tent = tentModel(perTent);
  const { gap, lane } = TENT_SPACING[tent.form];
  const unit = tent.w + gap;
  const perSector = Math.min(tentsPerSector(perTent), Math.max(2, 2 * Math.ceil(tents / 2)));
  const cols = perSector / 2;
  const n = Math.ceil(tents / perSector);
  const sectorW = cols * unit - gap;
  const sectorD = 2 * tent.d + lane;

  // Les services du front sud : à droite du portail ce qu'on livre, à gauche ce qui accueille.
  const blocks = bare ? { near: [], far: [], children: null, parking: null } : commonBlocks(c, sizing);

  // La grille d'îlots dont l'enceinte est la plus proche d'un rectangle de 4 sur 3.
  let best = { cols: 1, rows: n, score: Infinity };
  for (let k = 1; k <= n; k++) {
    const rows = Math.ceil(n / k);
    const w = bands(k, sectorW, STREET).length + 2 * (MARGIN + 5);
    const d = bands(rows, sectorD, BACK).length + FRONT + 2 * MARGIN + (rows >= 3 ? PLAZA : 0);
    // Une ligne presque vide vaut moins qu'une grille pleine.
    const score = Math.abs(Math.log(w / d / 1.3)) + (0.35 * (k * rows - n)) / n;
    if (score < best.score) best = { cols: k, rows, score };
  }
  const plaza = best.rows >= 3;
  const near: ServiceBlock[] = blocks.parking ? [...blocks.near, blocks.parking] : blocks.near;
  const far = plaza ? blocks.far.slice(0, 1) : blocks.children ? [...blocks.far, blocks.children] : blocks.far;
  // Rien au sud à desservir : le camp nu d'un site hybride s'arrête à sa rue.
  const front = near.length + far.length > 0 ? FRONT : 7;
  const half = Math.max(rowLength(near, 3), rowLength(far, 3)) + 5;

  const bx = bands(best.cols, sectorW, STREET);
  const W = Math.max(bx.length + 2 * (MARGIN + 5), 2 * half + 2 * MARGIN);
  const xs = bx.centres.map((v) => v - bx.length / 2);

  // Du nord au sud : les rangs du haut, la place, les rangs du bas, puis le front.
  const top = plaza ? Math.ceil(best.rows / 2) : best.rows;
  const zs: number[] = [];
  let z = MARGIN;
  const upper = bands(top, sectorD, BACK);
  zs.push(...upper.centres.map((v) => z + v));
  z += upper.length;
  let plazaZ = 0;
  if (plaza) {
    plazaZ = z + PLAZA / 2;
    z += PLAZA;
    const lower = bands(best.rows - top, sectorD, BACK);
    zs.push(...lower.centres.map((v) => z + v));
    z += lower.length;
  }
  const frontZ = z;
  const D = z + front + MARGIN;
  const shift = -D / 2;

  const places: Place[] = [];
  const groups: PlaceGroup[] = [];
  const services: ServiceUnit[] = [];
  const masts: { x: number; z: number }[] = [];
  const walk: Rect[] = [];
  const shade: { x: number; z: number }[] = [];

  let left = tents;
  let owed = 0;
  let toiletsLeft = sizing.toilets.full;
  for (let r = 0; r < best.rows && left > 0; r++) {
    for (let k = 0; k < best.cols && left > 0; k++) {
      const g = groups.length;
      const cx = xs[k];
      const cz = zs[r] + shift;
      const here = Math.min(perSector, left);
      left -= here;
      const code = letters(g);
      for (let i = 0; i < here; i++) {
        // On remplit les deux rangs en parallèle : un îlot incomplet reste face à face.
        const north = i % 2 === 0;
        const x = cx - sectorW / 2 + tent.w / 2 + Math.floor(i / 2) * unit;
        places.push({
          code: `${code}-${two(i + 1)}`,
          kind: "tent",
          group: g,
          level: 0,
          x,
          z: cz + (north ? -1 : 1) * (lane / 2 + tent.d / 2),
          w: tent.w,
          d: tent.d,
          rot: north ? 0 : Math.PI,
          beds: perTent,
          used: 0,
          model: 0,
        });
      }
      groups.push({ code, kind: "tents", top: tent.ridge, lane, x: cx, z: cz, w: sectorW, d: sectorD, beds: here * perTent, used: 0, cells: here });
      walk.push({ x: cx, z: cz, w: sectorW, d: lane - 2.2 });

      // Latrines au bout de l'îlot, du côté extérieur ; le compte total tombe juste au repère.
      const side = cx < -0.1 ? -1 : 1;
      owed += (sizing.toilets.full * here) / tents;
      const last = left <= 0;
      const cabins = last ? toiletsLeft : Math.min(toiletsLeft, Math.floor(owed + 1e-6));
      if (cabins >= 3 || (last && cabins > 0)) {
        const fit = Math.max(3, Math.floor((sectorD + 1 - 0.5) / 1.25));
        const rowsOf = Math.ceil(cabins / fit);
        for (let b = 0, rest = cabins; b < rowsOf; b++) {
          const count = Math.min(fit, rest);
          rest -= count;
          services.push({ kind: "toilets", x: cx + side * (sectorW / 2 + 3.6 + b * (TOILET_DEPTH + 1.2)), z: cz, w: toiletBlockLength(count), d: TOILET_DEPTH, rot: (-side * Math.PI) / 2, count });
        }
        owed -= cabins;
        toiletsLeft -= cabins;
      }
      masts.push({ x: cx - side * (sectorW / 2 + 2.6), z: cz });
      if (sectorW > 40) masts.push({ x: cx, z: cz });
      shade.push({ x: cx - side * (sectorW / 2 + 3), z: cz + sectorD / 2 + BACK / 2 });
    }
  }

  // --- la place commune : l'eau à l'est, les enfants à l'ouest --------------------------
  if (plaza) {
    const pz = plazaZ + shift;
    if (!bare) services.push(...placeRow([waterBlock(sizing)], 7, pz, 1, 3, 0));
    if (blocks.children) services.push(...placeRow([blocks.children], -7, pz, -1, 3, 0));
    walk.push({ x: 0, z: pz, w: 11, d: PLAZA - 6 });
    masts.push({ x: -5.5, z: pz - PLAZA / 2 + 3 }, { x: 5.5, z: pz - PLAZA / 2 + 3 });
    shade.push({ x: -W / 2 + 12, z: pz }, { x: W / 2 - 12, z: pz }, { x: -24, z: pz - 4 });
  }

  // --- le front sud -----------------------------------------------------------------------
  const rowZ = frontZ + shift + 10;
  services.push(...placeRow(near, 5, rowZ, 1, 3, 0), ...placeRow(far, -5, rowZ, -1, 3, 0));
  if (front === FRONT) {
    const court = rowZ + 9.5;
    walk.push({ x: 0, z: court, w: Math.min(W - 16, 2 * half), d: 6 });
    masts.push({ x: -W / 4, z: court + 3.5 }, { x: W / 4, z: court + 3.5 });
    if (W > 120) masts.push({ x: 0, z: rowZ - 7 });
    shade.push({ x: -W / 2 + 6, z: court + 2 }, { x: W / 2 - 6, z: court + 2 }, { x: -W / 2 + 14, z: court + 4 });
  }

  // --- voirie ------------------------------------------------------------------------------
  const street = frontZ + shift + 2.6;
  const roads: Rect[] = [
    { x: 0, z: (street + D / 2) / 2, w: 5, d: D / 2 - street },
    { x: 0, z: street, w: Math.min(W - 4, bx.length + STREET), d: 3.6 },
  ];
  const northZ = -D / 2 + MARGIN / 2;
  for (let k = 0; k + 1 < best.cols; k++) {
    const x = (xs[k] + xs[k + 1]) / 2;
    roads.push({ x, z: (northZ + street) / 2, w: 3.6, d: street - northZ });
  }
  if (plaza) roads.push({ x: 0, z: plazaZ + shift + PLAZA / 2 - 2, w: Math.min(W - 4, bx.length + STREET), d: 3 });

  return { site: { w: round1(W), d: round1(D) }, tent, wanted, places, groups, services, masts, roads, walk, shade };
}

/** Le point devant la porte d'une tente. */
export const doorstep = (p: Rect, out = 1.2) => toSite(p, 0, p.d / 2 + out);
