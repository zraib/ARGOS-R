// ============================================================================
// IRIS — le plan d'un bâtiment en dur
//
// École, collège, lycée : des salles de classe de 8 × 7 m sur une galerie qui
// donne sur la cour, en barre, en L ou en U selon leur nombre. Abri dédié : des
// chambres de douze lits de part et d'autre d'un couloir. Autre établissement :
// une ou plusieurs grandes salles, lits par box de huit. Le nombre de salles
// et de niveaux suit la capacité, à 3,5 m² par personne.
// ============================================================================

import { DRAW_LIMITS, STOREY_M } from "./norms";
import { boundsOf, extent, letters, split, toSite, two } from "./geometry";
import { TOILET_DEPTH, commonBlocks, placeRow, rowLength, toiletBlockLength } from "./services";
import type { Hall, Place, PlaceGroup, Rect, ServiceUnit, ShelterConfig, SiteSizing, Wing } from "./types";

export interface BuildingPlan {
  site: { w: number; d: number };
  levels: number;
  places: Place[];
  groups: PlaceGroup[];
  wings: Wing[];
  halls: Hall[];
  services: ServiceUnit[];
  masts: { x: number; z: number }[];
  roads: Rect[];
  paved: Rect[];
  walk: Rect[];
  shade: { x: number; z: number }[];
  pitch: Rect | null;
}

interface RoomKind {
  w: number;
  d: number;
  beds: number;
  walk: number;
  sides: 1 | 2;
  /** Niveaux pour `n` salles. */
  levels: (n: number) => number;
}

export const ROOMS: Record<"ecole" | "college" | "lycee" | "dedie", RoomKind> = {
  ecole: { w: 8, d: 7, beds: 16, walk: 2.6, sides: 1, levels: (n) => (n <= 14 ? 1 : 2) },
  college: { w: 8, d: 7, beds: 16, walk: 2.6, sides: 1, levels: (n) => (n <= 6 ? 1 : n <= 48 ? 2 : 3) },
  lycee: { w: 8, d: 7, beds: 16, walk: 2.6, sides: 1, levels: (n) => (n <= 10 ? 2 : 3) },
  dedie: { w: 6.2, d: 6.8, beds: 12, walk: 2.4, sides: 2, levels: (n) => (n <= 10 ? 1 : n <= 48 ? 2 : 3) },
};

const STAIRS = 3.6;
const YARD = 26;
const MARGIN = 6;

/** Les longueurs d'aile (en salles par niveau) d'un bâtiment sur cour. */
export function courtyardWings(perLevel: number): number[] {
  if (perLevel <= 6) return [perLevel];
  if (perLevel <= 12) return [Math.ceil(perLevel * 0.6), perLevel - Math.ceil(perLevel * 0.6)];
  const back = Math.max(4, Math.round(perLevel * 0.4));
  const west = Math.ceil((perLevel - back) / 2);
  return [back, west, perLevel - back - west];
}

export function wing(k: RoomKind, rooms: number, levels: number): Wing {
  const stairs = levels > 1 ? STAIRS : 0;
  return { x: 0, z: 0, rot: 0, rooms, sides: k.sides, levels, roomW: k.w, roomD: k.d, walk: k.walk, stairs, w: rooms * k.w + stairs, d: k.sides * k.d + k.walk };
}

/** Les ailes posées : barre, L ou U sur cour ; au-delà de trente salles par niveau, des barres parallèles. */
function layWings(kind: keyof typeof ROOMS, n: number): Wing[] {
  const k = ROOMS[kind];
  const levels = k.levels(n);
  if (kind === "dedie") {
    // Salles sur deux côtés : des barres parallèles de huit chambres de long au plus.
    const pairs = Math.max(1, Math.ceil(n / levels / 2));
    return bars(split(pairs, Math.ceil(pairs / 8)).map((r) => wing(k, r, levels)), 13);
  }
  const perLevel = Math.max(1, Math.ceil(n / levels));
  if (perLevel > 30) return bars(split(perLevel, Math.ceil(perLevel / 10)).map((r) => wing(k, r, levels)), 15);
  const [back, west, east] = courtyardWings(perLevel).map((r) => wing(k, r, levels));
  const out = [back];
  const north = -back.d / 2;
  if (west) out.push({ ...west, rot: Math.PI / 2, x: -back.w / 2 - west.d / 2 - 0.4, z: north + west.w / 2 });
  if (east) out.push({ ...east, rot: -Math.PI / 2, x: back.w / 2 + east.d / 2 + 0.4, z: north + east.w / 2 });
  return out;
}

/** Des barres parallèles, sur une ou deux colonnes. */
function bars(list: Wing[], gap: number): Wing[] {
  const cols = list.length > 3 ? 2 : 1;
  const rows = Math.ceil(list.length / cols);
  const w = Math.max(...list.map((b) => b.w));
  const d = list[0].d;
  return list.map((b, i) => ({
    ...b,
    x: ((i % cols) - (cols - 1) / 2) * (w + gap),
    z: (Math.floor(i / cols) - (rows - 1) / 2) * (d + gap),
  }));
}

export function roomsOf(wings: Wing[], capacity: number): { places: Place[]; groups: PlaceGroup[] } {
  const slots: Place[] = [];
  const groups: PlaceGroup[] = wings.map((g, i) => ({ code: letters(i), kind: g.sides === 1 ? "wing" : "dorm", top: g.levels * STOREY_M, lane: 0, x: g.x, z: g.z, w: g.w, d: g.d, rot: g.rot, beds: 0, used: 0, cells: 0 }));
  const levels = Math.max(...wings.map((g) => g.levels));
  for (let level = 0; level < levels; level++) {
    let no = 0;
    wings.forEach((g, gi) => {
      if (level >= g.levels) return;
      for (let s = 0; s < g.sides; s++) {
        for (let r = 0; r < g.rooms; r++) {
          // Un côté : les salles au fond, la galerie devant. Deux côtés : de part et d'autre du couloir.
          const lx = -g.w / 2 + g.stairs + (r + 0.5) * g.roomW;
          const lz = g.sides === 1 ? -g.d / 2 + g.roomD / 2 : (s === 0 ? -1 : 1) * (g.walk / 2 + g.roomD / 2);
          const at = toSite(g, lx, lz);
          no += 1;
          slots.push({ code: `${level}.${two(no)}`, kind: "room", group: gi, level, x: at.x, z: at.z, w: g.roomW, d: g.roomD, rot: g.rot + (s === 1 ? Math.PI : 0), beds: 0, used: 0 });
        }
      }
    });
  }
  split(capacity, slots.length).forEach((beds, i) => {
    slots[i].beds = beds;
    groups[slots[i].group].beds += beds;
    groups[slots[i].group].cells += 1;
  });
  return { places: slots, groups };
}

const BAY = { w: 5.6, d: 5, beds: 8, aisle: 1.9 } as const;
const LOBBY = 7;

export function layHalls(capacity: number): Hall[] {
  const bays = Math.max(1, Math.ceil(capacity / BAY.beds));
  const count = Math.ceil(bays / 60);
  const per = Math.ceil(bays / count);
  const rows = per <= 6 ? 2 : per <= 18 ? 3 : per <= 40 ? 4 : 5;
  const cols = Math.ceil(per / rows);
  const w = cols * BAY.w + (cols + 1) * 0.5 + 5;
  const d = rows * BAY.d + (rows + 1) * BAY.aisle;
  // Autant de salles côte à côte que possible sans dépasser un site deux fois plus large que profond.
  const across = Math.max(1, Math.min(count, Math.round(Math.sqrt((count * (d + 14) * 1.6) / (w + 12)))));
  const down = Math.ceil(count / across);
  return Array.from({ length: count }, (_, i) => ({
    x: ((i % across) - (across - 1) / 2) * (w + 12),
    z: (Math.floor(i / across) - (down - 1) / 2) * (d + LOBBY + 9),
    w,
    d,
    rot: 0,
    rows,
    cols,
    eaves: 5,
    crown: 5 + d * 0.19,
  }));
}

export function baysOf(halls: Hall[], capacity: number): { places: Place[]; groups: PlaceGroup[] } {
  const places: Place[] = [];
  const groups: PlaceGroup[] = halls.map((h, i) => ({ code: `H${i + 1}`, kind: "hall", top: h.crown, lane: 0, x: h.x, z: h.z, w: h.w, d: h.d, beds: 0, used: 0, cells: 0 }));
  let left = capacity;
  halls.forEach((h, gi) => {
    let no = 0;
    for (let c = 0; c < h.cols; c++) {
      for (let r = 0; r < h.rows; r++) {
        if (left <= 0) return;
        const beds = Math.min(BAY.beds, left);
        left -= beds;
        no += 1;
        places.push({
          code: `${halls.length > 1 ? `H${gi + 1}-` : ""}${two(no)}`,
          kind: "bay",
          group: gi,
          level: 0,
          x: h.x - h.w / 2 + 2.5 + 0.5 + BAY.w / 2 + c * (BAY.w + 0.5),
          z: h.z - h.d / 2 + BAY.aisle + BAY.d / 2 + r * (BAY.d + BAY.aisle),
          w: BAY.w,
          d: BAY.d,
          rot: 0,
          beds,
          used: 0,
        });
        groups[gi].beds += beds;
        groups[gi].cells += 1;
      }
    }
  });
  return { places, groups };
}

/** Cabines par bloc, et l'écart entre un mur et l'axe du bloc qui lui fait face. */
const CABINS = 8;
const BEHIND = 4.5;

/**
 * Les latrines réparties derrière les ailes ou les salles, à proportion de ceux
 * qui y dorment, et un mât d'éclairage entre deux blocs.
 */
function latrines(units: readonly (Wing | Hall)[], groups: readonly PlaceGroup[], total: number): { cabins: ServiceUnit[]; lamps: { x: number; z: number }[] } {
  const beds = groups.reduce((s, g) => s + g.beds, 0);
  const cabins: ServiceUnit[] = [];
  const lamps: { x: number; z: number }[] = [];
  let seen = 0;
  let given = 0;
  units.forEach((u, i) => {
    seen += groups[i].beds;
    const count = Math.round((total * seen) / Math.max(1, beds)) - given;
    given += count;
    if (count <= 0) return;
    const blocks = split(count, Math.ceil(count / CABINS));
    const step = u.w / blocks.length;
    const behind = -(u.d / 2 + BEHIND);
    blocks.forEach((n, k) => cabins.push({ kind: "toilets", ...toSite(u, (k + 0.5) * step - u.w / 2, behind), w: toiletBlockLength(n), d: TOILET_DEPTH, rot: u.rot, count: n }));
    const between = blocks.length > 1 ? step - u.w / 2 : toiletBlockLength(count) / 2 + 1.4;
    if (lamps.length < 10) lamps.push(toSite(u, between, behind));
  });
  return { cabins, lamps };
}

/** « Stade », « complexe sportif », « gymnase » : la seule chose que le nom d'un établissement « autre » nous apprenne. */
export const isSportsSite = (name: string) => /stade|sport|gymnas|omnisport|stadium|ملعب|رياض/i.test(name);

export function planBuilding(c: ShelterConfig, sizing: SiteSizing): BuildingPlan {
  const capacity = Math.min(Math.max(1, c.capacity), DRAW_LIMITS.buildingBeds);
  const kind = c.kind === "dur" ? (c.building ?? "autre") : "autre";
  const grand = kind === "autre";
  const wings = grand ? [] : layWings(kind, Math.max(1, Math.ceil(capacity / ROOMS[kind].beds)));
  const halls = grand ? layHalls(capacity) : [];
  const { places, groups } = grand ? baysOf(halls, capacity) : roomsOf(wings, capacity);
  const levels = Math.max(1, ...wings.map((g) => g.levels));

  // L'emprise bâtie, entrées des grandes salles comprises.
  const built: Rect[] = [...wings, ...halls.map((h) => ({ x: h.x, z: h.z + LOBBY / 2, w: h.w, d: h.d + LOBBY }))];
  const sports = grand && c.kind === "dur" && isSportsSite(c.nom);
  const bb = boundsOf(built);
  let pitch: Rect | null = null;
  if (sports) {
    pitch = { x: bb.x1 + 12 + 19, z: (bb.z0 + bb.z1) / 2, w: 58, d: 32, rot: Math.PI / 2 };
    built.push({ ...pitch, w: pitch.w + 6, d: pitch.d + 14 });
  }
  const b = boundsOf(built);

  const blocks = commonBlocks(c, sizing);
  const half = rowLength(blocks.far, 3) + 5;

  // Les latrines derrière chaque aile et chaque salle : personne ne traverse le site la nuit.
  const { cabins, lamps } = latrines(wings.length > 0 ? wings : halls, groups, sizing.toilets.full);
  // L'emprise à clore : le bâti et ses latrines.
  const o = boundsOf([...built, ...cabins]);
  const yardD = Math.max(YARD, b.z1 - b.z0 < 12 ? 30 : YARD);

  const x0 = Math.min(o.x0 - MARGIN, -half - 4 + (b.x0 + b.x1) / 2);
  // Le bord est de la cour : l'espace enfants, puis les véhicules, nez vers la cour.
  const aside = [...(blocks.children ? [{ b: blocks.children, w: blocks.children.w, d: blocks.children.d, rot: 0 }] : []), ...(blocks.parking ? [{ b: blocks.parking, w: blocks.parking.d, d: blocks.parking.w, rot: -Math.PI / 2 }] : [])];
  const asideD = aside.reduce((s, a) => s + a.d + 3, 0);
  const asideW = Math.max(0, ...aside.map((a) => a.w)) + (aside.length > 0 ? 4 : 0);
  const middle = (b.x0 + b.x1) / 2;
  const right = rowLength(blocks.near, 3) + 5;
  // Une file courte laisse la place à côté d'elle ; une longue repousse le bord.
  const x1 = Math.max(o.x1 + (asideD > yardD + 4 ? asideW + 4 : 6), middle + right + asideW);
  const z0 = o.z0 - 5;
  const z1 = b.z1 + yardD + 12;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const W = x1 - x0;
  const D = z1 - z0;

  const services: ServiceUnit[] = [...cabins];
  const gate = (b.x0 + b.x1) / 2;
  const rowZ = z1 - 10;
  services.push(...placeRow(blocks.near, gate + 5, rowZ, 1, 3, 0), ...placeRow(blocks.far, gate - 5, rowZ, -1, 3, 0));

  let az = z1 - 5;
  for (const a of aside) {
    for (const u of a.b.units) services.push({ ...u, rot: a.rot, x: x1 - 2.5 - a.w / 2, z: az - a.d / 2 });
    az -= a.d + 3;
  }

  const yardZ = b.z1 + yardD / 2 - 2;
  const walk: Rect[] = [{ x: gate, z: yardZ, w: Math.min(2 * (x1 - asideW - 3 - gate), Math.max(24, b.x1 - b.x0)), d: yardD - 14 }];
  // La cour intérieure d'un L ou d'un U.
  if (!grand && wings.length > 1 && wings[1].rot !== 0) {
    const south = Math.max(...wings.slice(1).map((g) => g.z + extent(g).d / 2));
    const court = wings[0];
    walk.push({ x: court.x, z: (court.z + court.d / 2 + south) / 2, w: court.w - 3, d: Math.max(4, south - court.z - court.d / 2 - 2) });
  }
  const masts = [
    { x: gate - 8, z: yardZ + 3 },
    { x: gate + 8, z: yardZ + 3 },
    { x: b.x0 + 2, z: b.z1 + 4 },
    { x: b.x1 - 2, z: b.z1 + 4 },
    ...lamps,
  ];
  const roads: Rect[] = [
    { x: gate, z: (z1 + b.z1 + 3) / 2, w: 5, d: z1 - b.z1 - 3 },
    { x: (b.x0 + b.x1) / 2, z: b.z1 + 3.4, w: Math.min(b.x1 - b.x0 + 4, W - 4), d: 3.4 },
  ];
  const shade = [
    { x: gate - 14, z: yardZ - 1 },
    { x: gate + 14, z: yardZ - 1 },
    { x: gate - 24, z: yardZ + 2 },
    { x: gate + 25, z: yardZ + 1 },
    { x: b.x1 + 4, z: b.z0 + 2 },
    { x: x1 - 4, z: z1 - 4 },
    { x: x0 + 4, z: z1 - 4 },
  ];

  // On recentre l'enceinte sur l'origine.
  const move = <T extends { x: number; z: number }>(o: T): T => ({ ...o, x: o.x - cx, z: o.z - cz });
  return {
    site: { w: Math.round(W * 10) / 10, d: Math.round(D * 10) / 10 },
    levels,
    places: places.map(move),
    groups: groups.map(move),
    wings: wings.map(move),
    halls: halls.map(move),
    services: services.map(move),
    masts: masts.map(move),
    roads: roads.map(move),
    paved: [{ x: 0, z: 0, w: W - 2.4, d: D - 2.4 }],
    walk: walk.map(move),
    shade: shade.map(move),
    pitch: pitch ? move(pitch) : null,
  };
}

export const HALL_LOBBY = LOBBY;
