// ============================================================================
// IRIS — les composants d'un abri composé à la main (ADR 0054)
//
// Un composant est ce qu'on pose d'un geste : un bloc de tentes, un bâtiment,
// un point d'eau, une rangée de latrines. `partPlan` le décrit dans SON repère,
// en mètres, le centre à l'origine et la façade au sud ; `layout.ts` l'amène à
// sa place sur le site. Les mêmes tentes, les mêmes salles et les mêmes
// latrines que l'implantation calculée : la 3D et le plan ne font pas de
// différence entre un site composé et un site calculé.
//
// Les réglages et leurs bornes sont ceux du serveur (`shelter.layout.ts`) ; un
// test compare les deux tables.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { ROOMS, HALL_LOBBY, baysOf, layHalls, roomsOf, wing } from "./building";
import { TENT_SPACING, tentModel } from "./camp";
import { extent, letters, toSite, two } from "./geometry";
import { SITE_NORMS } from "./norms";
import { PALLETS, SERVICE_SIZE, TOILET_DEPTH, parkingLength, toiletBlockLength, waterUnits } from "./services";
import type { Hall, Place, PlaceGroup, Rect, ServiceUnit, ShelterConfig, TentModel, Wing } from "./types";

type Schemas = components["schemas"];
export type ShelterPart = Schemas["ShelterPart"];
export type PartType = ShelterPart["type"];
/** Ce qu'on compose, avant que le serveur ne signe et ne date. */
export type LayoutDraft = Schemas["ShelterLayoutDto"];
export type ShelterLayout = LayoutDraft & Partial<Pick<Schemas["ShelterLayout"], "at" | "by">>;
export type PartParam = "count" | "perTent" | "rows" | "rooms" | "levels" | "beds" | "tanks" | "tankM3" | "taps" | "w" | "d";

/** Pour chaque composant, ses réglages : minimum, maximum, valeur de départ. */
export const PART_PARAMS: Record<PartType, Partial<Record<PartParam, readonly [min: number, max: number, start: number]>>> = {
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
/** Un terrain de sport, ses dégagements et sa tribune. */
const PITCH = { w: 58, d: 32, around: { w: 64, d: 46 } } as const;

/** Où l'on dort sous un toit en dur. */
export const isBuilding = (t: PartType) => t === "wing" || t === "dorm" || t === "hall";
export const isLodging = (t: PartType) => t === "tents" || isBuilding(t);

const degrees = (rad: number) => ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360;
export const radians = (deg: number) => (deg * Math.PI) / 180;
export { degrees };

/** La valeur d'un réglage, ou sa valeur de départ. */
export const param = (p: Pick<ShelterPart, "type"> & Partial<ShelterPart>, key: PartParam): number => p[key] ?? PART_PARAMS[p.type][key]?.[2] ?? 0;

/** Un composant neuf, avec ses réglages de départ. */
export function newPart(type: PartType, id: string, over: Partial<ShelterPart> = {}): ShelterPart {
  const start = Object.fromEntries(Object.entries(PART_PARAMS[type]).map(([k, v]) => [k, v[2]]));
  return { id, type, x: 0, z: 0, rot: 0, ...start, ...over };
}

/** Les places d'un bâtiment à 3,5 m² par personne : ce que ses salles tiennent sans se serrer. */
export function standardBeds(p: Pick<ShelterPart, "type"> & Partial<ShelterPart>): number {
  if (p.type !== "wing" && p.type !== "dorm") return param(p, "beds");
  const k = p.type === "wing" ? ROOMS.ecole : ROOMS.dedie;
  return param(p, "rooms") * param(p, "levels") * k.sides * k.beds;
}

/** Un composant dans son repère : le centre à l'origine, la façade au sud. */
export interface PartPlan {
  /** Son emprise, celle qu'on prend du pointeur. */
  w: number;
  d: number;
  places: Place[];
  groups: PlaceGroup[];
  wings: Wing[];
  halls: Hall[];
  services: ServiceUnit[];
  masts: { x: number; z: number }[];
  trees: { x: number; z: number }[];
  roads: Rect[];
  walk: Rect[];
  paved: Rect[];
  pitch: Rect | null;
  tent: TentModel | null;
  /** Ce qui occupe vraiment le sol : deux composants ne peuvent pas l'occuper ensemble. */
  solids: Rect[];
}

const EMPTY: Omit<PartPlan, "w" | "d"> = { places: [], groups: [], wings: [], halls: [], services: [], masts: [], trees: [], roads: [], walk: [], paved: [], pitch: null, tent: null, solids: [] };

/** Un bloc de tentes : une rangée, ou deux qui se font face sur une allée. */
function tentBlock(count: number, perTent: number, rows: number): PartPlan {
  const tent = tentModel(perTent);
  const { gap, lane } = TENT_SPACING[tent.form];
  const two_ = rows === 2 && count > 1;
  const cols = two_ ? Math.ceil(count / 2) : count;
  const w = cols * (tent.w + gap) - gap;
  const d = two_ ? 2 * tent.d + lane : tent.d;
  const places = Array.from({ length: count }, (_, i): Place => {
    const col = two_ ? Math.floor(i / 2) : i;
    const north = two_ ? i % 2 === 0 : true;
    return {
      code: two(i + 1),
      kind: "tent",
      group: 0,
      level: 0,
      x: -w / 2 + tent.w / 2 + col * (tent.w + gap),
      z: two_ ? (north ? -1 : 1) * (lane / 2 + tent.d / 2) : 0,
      w: tent.w,
      d: tent.d,
      rot: north ? 0 : Math.PI,
      beds: perTent,
      used: 0,
      model: 0,
    };
  });
  return {
    ...EMPTY,
    w,
    d,
    places,
    groups: [{ code: "T", kind: "tents", top: tent.ridge, lane: two_ ? lane : 0, x: 0, z: 0, w, d, beds: count * perTent, used: 0, cells: count }],
    walk: two_ ? [{ x: 0, z: 0, w, d: lane - 2.2 }] : [],
    tent,
    solids: places,
  };
}

function rooms(type: "wing" | "dorm", perLevel: number, levels: number, beds: number): PartPlan {
  const g = wing(type === "wing" ? ROOMS.ecole : ROOMS.dedie, perLevel, levels);
  const { places, groups } = roomsOf([g], beds);
  return { ...EMPTY, w: g.w, d: g.d, places, groups, wings: [g], paved: [{ x: 0, z: 1.5, w: g.w + 5, d: g.d + 8 }], walk: [{ x: 0, z: g.d / 2 + 2.2, w: g.w, d: 2.4 }], solids: [g] };
}

function bigHall(beds: number): PartPlan {
  // L'entrée est au sud de la salle : l'emprise la comprend, la salle s'écarte d'autant.
  const h: Hall = { ...layHalls(beds)[0], x: 0, z: -HALL_LOBBY / 2 };
  const { places, groups } = baysOf([h], beds);
  const d = h.d + HALL_LOBBY;
  return { ...EMPTY, w: h.w, d, places, groups, halls: [h], paved: [{ x: 0, z: 1, w: h.w + 5, d: d + 6 }], walk: [{ x: 0, z: d / 2 + 1.6, w: h.w * 0.7, d: 2 }], solids: [{ x: 0, z: 0, w: h.w, d }] };
}

const alone = (u: Omit<ServiceUnit, "rot" | "x" | "z">): PartPlan => {
  const unit: ServiceUnit = { ...u, x: 0, z: 0, rot: 0 };
  return { ...EMPTY, w: u.w, d: u.d, services: [unit], solids: [unit] };
};

export function partPlan(p: Pick<ShelterPart, "type"> & Partial<ShelterPart>, supplies: ShelterConfig["supplies"] = "ok"): PartPlan {
  const v = (k: PartParam) => param(p, k);
  switch (p.type) {
    case "tents":
      return tentBlock(v("count"), v("perTent"), v("rows"));
    case "wing":
    case "dorm":
      return rooms(p.type, v("rooms"), v("levels"), v("beds"));
    case "hall":
      return bigHall(v("beds"));
    case "water": {
      const b = waterUnits(v("tanks"), v("tankM3"), v("taps"));
      const units = b.units.map((u): ServiceUnit => ({ ...u, rot: 0 }));
      return { ...EMPTY, w: b.w, d: b.d, services: units, solids: units };
    }
    case "toilets":
      return alone({ kind: "toilets", w: toiletBlockLength(v("count")), d: TOILET_DEPTH, count: v("count") });
    case "parking":
      return alone({ kind: "parking", w: parkingLength(v("count")), d: 7.5, count: v("count") });
    case "mast":
      return { ...EMPTY, w: 1, d: 1, masts: [{ x: 0, z: 0 }], solids: [{ x: 0, z: 0, w: 0.5, d: 0.5 }] };
    case "tree":
      return { ...EMPTY, w: 2, d: 2, trees: [{ x: 0, z: 0 }], solids: [{ x: 0, z: 0, w: 0.6, d: 0.6 }] };
    case "road":
      return { ...EMPTY, w: v("w"), d: v("d"), roads: [{ x: 0, z: 0, w: v("w"), d: v("d") }], walk: [{ x: 0, z: 0, w: v("w"), d: v("d") }] };
    case "pitch":
      return { ...EMPTY, w: PITCH.around.w, d: PITCH.around.d, pitch: { x: 0, z: 0, w: PITCH.w, d: PITCH.d }, solids: [{ x: 0, z: 0, ...PITCH.around }] };
    default: {
      const [w, d] = SERVICE_SIZE[p.type];
      return alone({ kind: p.type, w, d, count: p.type === "store" ? PALLETS[supplies] : 1 });
    }
  }
}

const cache = new Map<string, PartPlan>();
/** Le même composant, réglé pareil, ne se dessine qu'une fois : le glisser reste fluide. */
export function cachedPartPlan(p: ShelterPart, supplies: ShelterConfig["supplies"] = "ok"): PartPlan {
  const key = `${p.type}|${supplies}|${Object.keys(PART_PARAMS[p.type]).map((k) => param(p, k as PartParam)).join("|")}`;
  let plan = cache.get(key);
  if (!plan) {
    if (cache.size > 400) cache.clear();
    cache.set(key, (plan = partPlan(p, supplies)));
  }
  return plan;
}

/** L'emprise d'un composant à sa place, tournée. */
export function partRect(p: ShelterPart): Rect & { rot: number } {
  const { w, d } = cachedPartPlan(p);
  return { x: p.x, z: p.z, w, d, rot: radians(p.rot) };
}

/** Ce que le composant occupe au sol, dans le repère du site. */
export function partSolids(p: ShelterPart): Rect[] {
  const at = partRect(p);
  return cachedPartPlan(p).solids.map((s) => ({ ...toSite(at, s.x, s.z), w: s.w, d: s.d, rot: at.rot + (s.rot ?? 0) }));
}

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export function boxOf(r: Rect): Box {
  const e = extent(r);
  return { x0: r.x - e.w / 2, x1: r.x + e.w / 2, z0: r.z - e.d / 2, z1: r.z + e.d / 2 };
}

/** Personnes logées par un composant. */
export function partBeds(p: ShelterPart): number {
  return p.type === "tents" ? param(p, "count") * param(p, "perTent") : isBuilding(p.type) ? param(p, "beds") : 0;
}

/** Surface couverte par personne d'un bâtiment, sous le repère quand on y serre trop de monde. */
export function areaPerPerson(p: ShelterPart): number | null {
  if (!isBuilding(p.type)) return null;
  const area = cachedPartPlan(p).places.reduce((s, v) => s + v.w * v.d, 0);
  return Math.round((10 * area) / Math.max(1, partBeds(p))) / 10;
}
export const CROWDED_M2 = SITE_NORMS.coveredM2PerPerson;

/** Le repère de chaque lieu où l'on dort : « T1 », « A », « H1 », dans l'ordre du plan. */
export function partCodes(parts: readonly ShelterPart[]): Map<string, string> {
  const codes = new Map<string, string>();
  const n = { tents: 0, rooms: 0, hall: 0 };
  for (const p of parts) {
    if (p.type === "tents") codes.set(p.id, `T${++n.tents}`);
    else if (p.type === "hall") codes.set(p.id, `H${++n.hall}`);
    else if (p.type === "wing" || p.type === "dorm") codes.set(p.id, letters(n.rooms++));
  }
  return codes;
}
