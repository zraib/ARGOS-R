// ============================================================================
// IRIS — le plan à plat d'un abri, en tracés (ADR 0054)
//
// Un plan de site, ou un seul composant, devient quelques chaînes de tracé SVG
// rangées par couche : toute la toile des tentes d'un trait, tous les murs d'un
// autre. Un camp de mille tentes se dessine en vingt tracés, et la vue se
// déplace sans rien recalculer. En mètres, le nord en haut : x va vers la
// droite, z vers le bas.
//
// Module PUR : ni React ni couleur. `PlanInk` pose les couleurs.
// ============================================================================

import { HALL_LOBBY } from "./building";
import { extent, placeBeds, toSite } from "./geometry";
import type { Hall, Place, PlaceGroup, Rect, ServiceUnit, SitePlan, TentModel, Wing } from "./types";

/** Ce qui se dessine : un site entier ou un composant dans son repère. */
export interface Drawable {
  places: readonly Place[];
  groups: readonly PlaceGroup[];
  wings: readonly Wing[];
  halls: readonly Hall[];
  services: readonly ServiceUnit[];
  masts: readonly { x: number; z: number }[];
  trees: readonly { x: number; z: number; size?: number }[];
  roads: readonly Rect[];
  paved: readonly Rect[];
  pitch: Rect | null;
  tentModels: readonly TentModel[];
  /** Le terrain clos : ce qui pousse au dehors ne se dessine pas, les cotes s'y lisent. */
  site?: { w: number; d: number };
}

export type InkLayer =
  | "paved" | "lane" | "road" | "turf" | "turfLine"
  | "tent" | "tentShade" | "tentLine" | "tentDoor"
  | "slab" | "roof" | "room" | "wall" | "window" | "door" | "stairs" | "bay" | "lobby"
  | "used" | "bed" | "taken" | "pillow"
  | "cabin" | "cabinLater" | "cabinLine" | "tank" | "tap" | "common" | "commonLine" | "parking" | "parkingLine" | "vehicle"
  | "mast" | "tree";
export type Inks = Partial<Record<InkLayer, string>>;

const f = (v: number) => String(Math.round(v * 100) / 100);

class Pen {
  private out: Partial<Record<InkLayer, string[]>> = {};
  private at: Rect = { x: 0, z: 0, w: 0, d: 0 };

  /** Les coordonnées qui suivent sont dans le repère de `r`. */
  on(r: Rect): this {
    this.at = r;
    return this;
  }
  private put(layer: InkLayer, d: string): this {
    (this.out[layer] ??= []).push(d);
    return this;
  }
  private p(x: number, z: number): string {
    const s = toSite(this.at, x, z);
    return `${f(s.x)} ${f(s.z)}`;
  }
  poly(layer: InkLayer, points: readonly (readonly [number, number])[], close = true): this {
    return this.put(layer, `M${points.map(([x, z]) => this.p(x, z)).join("L")}${close ? "Z" : ""}`);
  }
  box(layer: InkLayer, x0: number, x1: number, z0: number, z1: number): this {
    return this.poly(layer, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  }
  /** Le rectangle courant, rentré de `inset`. */
  full(layer: InkLayer, inset = 0): this {
    const [w, d] = [this.at.w / 2 - inset, this.at.d / 2 - inset];
    return this.box(layer, -w, w, -d, d);
  }
  line(layer: InkLayer, x0: number, z0: number, x1: number, z1: number): this {
    return this.poly(layer, [[x0, z0], [x1, z1]], false);
  }
  circle(layer: InkLayer, x: number, z: number, r: number): this {
    return this.put(layer, `M${this.p(x - r, z)}A${f(r)} ${f(r)} 0 1 0 ${this.p(x + r, z)}A${f(r)} ${f(r)} 0 1 0 ${this.p(x - r, z)}Z`);
  }
  /** Une porte ouverte : le vantail et l'arc qu'il balaie, vers l'intérieur (−z). */
  swing(layer: InkLayer, x: number, z: number, w: number): this {
    return this.put(layer, `M${this.p(x, z)}L${this.p(x, z - w)}A${f(w)} ${f(w)} 0 0 1 ${this.p(x + w, z)}`);
  }
  inks(): Inks {
    return Object.fromEntries(Object.entries(this.out).map(([k, v]) => [k, v.join("")]));
  }
}

function drawTent(pen: Pen, p: Place, model: TentModel | undefined): void {
  const [w, d] = [p.w / 2, p.d / 2];
  pen.on(p).full("tent");
  // Une pente à l'ombre et le faîte : on lit un toit, pas une case.
  pen.box("tentShade", 0, w, -d, d).line("tentLine", 0, -d, 0, d);
  const bays = Math.max(1, Math.round(p.d / 5));
  if (model && model.form !== "family") for (let i = 1; i < bays; i++) pen.line("tentLine", -w, -d + (p.d * i) / bays, w, -d + (p.d * i) / bays);
  // L'entrée, sur le pignon de façade.
  const door = model?.form === "family" || !model ? 0.55 : model.form === "collective" ? 0.9 : 1.5;
  pen.line("tentDoor", -door, d, door, d);
}

function drawWing(pen: Pen, w: Wing, level: number): void {
  pen.on(w);
  if (level >= w.levels) {
    pen.full("roof");
    return;
  }
  const [x0, x1, z0, z1] = [-w.w / 2, w.w / 2, -w.d / 2, w.d / 2];
  const rooms0 = x0 + w.stairs;
  pen.full("slab");
  if (w.sides === 1) {
    const front = z0 + w.roomD;
    pen.box("wall", x0, x1, z0, front);
    // La galerie : ses piliers, sans mur.
    for (let i = 0; i <= w.rooms * 2; i++) {
      const x = Math.min(x1 - 0.2, Math.max(rooms0 + 0.2, rooms0 + (i * w.roomW) / 2));
      pen.box("stairs", x - 0.15, x + 0.15, z1 - 0.35, z1 - 0.05);
    }
    if (w.stairs > 0) pen.poly("wall", [[x0, front], [x0, z1], [rooms0 - 1.5, z1]], false);
  } else {
    pen.full("wall");
    pen.line("window", x0, -0.7, x0, 0.7).line("window", x1, -0.7, x1, 0.7);
  }
  for (let r = 0; r < w.rooms; r++) {
    const c = rooms0 + (r + 0.5) * w.roomW;
    for (const s of [-1, 1]) {
      const at = c + s * w.roomW * 0.23;
      pen.line("window", at - 0.78, z0, at + 0.78, z0);
      if (w.sides === 2) pen.line("window", at - 0.78, z1, at + 0.78, z1);
    }
  }
  if (w.stairs > 0) {
    // Deux volées de marches.
    for (let i = 0; i <= 9; i++) pen.line("stairs", x0 + 0.3, z1 - 1.3 - i * 0.3, rooms0 - 0.3, z1 - 1.3 - i * 0.3);
    pen.line("stairs", x0 + w.stairs / 2, z1 - 1.3, x0 + w.stairs / 2, z1 - 4);
  }
}

function drawRoom(pen: Pen, p: Place): void {
  const door = -p.w * 0.32;
  pen.on(p).full("room").line("window", door - 0.5, p.d / 2, door + 0.5, p.d / 2).swing("door", door - 0.5, p.d / 2, 1);
}

function drawHall(pen: Pen, h: Hall, level: number): void {
  pen.on(h);
  const [x, z] = [h.w / 2, h.d / 2];
  const lobby = Math.min(16, h.w * 0.45) / 2;
  if (level > 0) {
    pen.full("roof").box("roof", -lobby, lobby, z, z + HALL_LOBBY - 1.6);
    return;
  }
  pen.full("slab").box("lobby", -lobby, lobby, z, z + HALL_LOBBY - 1.6).full("wall");
  pen.line("window", -1.6, z, 1.6, z).line("window", -lobby + 0.3, z + HALL_LOBBY - 1.6, lobby - 0.3, z + HALL_LOBBY - 1.6);
  // Les deux portes de secours de chaque pignon.
  for (const s of [-1, 1]) for (const k of [-0.28, 0.28]) pen.line("window", s * x, k * h.d - 0.95, s * x, k * h.d + 0.95);
}

function drawService(pen: Pen, s: ServiceUnit): void {
  pen.on(s);
  const [w, d] = [s.w / 2, s.d / 2];
  switch (s.kind) {
    case "toilets": {
      // Les cabines que demandent les hébergés du moment, puis celles d'un site plein.
      const cell = (s.w - 0.5) / Math.max(1, s.count);
      const now = s.now === undefined ? s.count : s.now;
      const split = -w + 0.25 + now * cell;
      if (now > 0) pen.box("cabin", -w, now >= s.count ? w : split, -d, d);
      if (now < s.count) pen.box("cabinLater", now > 0 ? split : -w, w, -d, d);
      for (let i = 1; i < s.count; i++) pen.line("cabinLine", -w + 0.25 + i * cell, -d, -w + 0.25 + i * cell, d);
      return;
    }
    case "water":
      if (s.tankM3 !== undefined) pen.circle("tank", 0, 0, w).circle("tank", 0, 0, w * 0.35);
      else pen.full("tap");
      return;
    case "parking":
      pen.full("parking");
      for (let i = 0; i <= s.count; i++) pen.line("parkingLine", -w + 0.3 + i * 3.4, -d + 0.5, -w + 0.3 + i * 3.4, d - 0.8);
      for (let i = 0; i < s.count; i++) {
        const x = -w + 0.3 + (i + 0.5) * 3.4;
        pen.box("vehicle", x - 1, x + 1, -2.8, 2.2).line("vehicle", x - 0.8, 0.8, x + 0.8, 0.8);
      }
      return;
    case "store":
      pen.full("common");
      for (let i = 0; i < s.count; i++) {
        const [x, z] = [-w + 1.1 + (i % 4) * 2.25, -d + 1.1 + Math.floor(i / 4) * 1.9];
        pen.box("commonLine", x - 0.55, x + 0.55, z - 0.46, z + 0.46);
      }
      return;
    case "children":
      pen.full("common");
      return;
    case "lighting":
      return;
    default:
      // Une tente de service, couchée : le faîte suit la façade.
      pen.full("common").line("commonLine", -w, 0, w, 0);
  }
}

function drawPitch(pen: Pen, p: Rect): void {
  const [x, z] = [p.w / 2, p.d / 2];
  pen.on(p).box("turf", -x - 2.5, x + 2.5, -z - 2.5, z + 2.5);
  pen.box("turfLine", -x + 0.6, x - 0.6, -z + 0.6, z - 0.6).line("turfLine", 0, -z + 0.6, 0, z - 0.6).circle("turfLine", 0, 0, 5);
  for (const s of [-1, 1]) pen.box("turfLine", s * (x - 0.6) - (s > 0 ? 8 : 0), s * (x - 0.6) + (s > 0 ? 0 : 8), -9, 9);
  // La tribune : cinq gradins sur un long côté.
  for (let i = 0; i < 5; i++) pen.box("turfLine", -16, 16, z + 2.7 + i * 0.75, z + 3.45 + i * 0.75);
}

/** Tout, sauf les lits. `level` : l'étage montré ; un bâtiment plus bas n'y laisse que son toit. */
export function drawPlan(plan: Drawable, level = 0): Inks {
  const pen = new Pen();
  for (const r of plan.paved) pen.on(r).full("paved");
  for (const g of plan.groups) if (g.lane > 0) pen.on(g).box("lane", -g.w / 2 - 0.8, g.w / 2 + 0.8, -g.lane / 2 + 0.4, g.lane / 2 - 0.4);
  for (const r of plan.roads) pen.on(r).full("road");
  if (plan.pitch) drawPitch(pen, plan.pitch);
  for (const w of plan.wings) drawWing(pen, w, level);
  for (const h of plan.halls) drawHall(pen, h, level);
  for (const p of plan.places) {
    if (p.kind === "tent") drawTent(pen, p, plan.tentModels[p.model ?? 0]);
    else if (p.level !== level) continue;
    else if (p.kind === "room") drawRoom(pen, p);
    else pen.on(p).full("bay", -0.1);
    // Le remplissage monte de la façade vers le fond, à la part des places prises.
    if (p.used > 0) pen.on(p).box("used", -p.w / 2 + 0.3, p.w / 2 - 0.3, p.d / 2 - 0.3 - (p.d - 0.6) * Math.min(1, p.used / Math.max(1, p.beds)), p.d / 2 - 0.3);
  }
  for (const s of plan.services) drawService(pen, s);
  pen.on({ x: 0, z: 0, w: 0, d: 0 });
  for (const m of plan.masts) pen.circle("mast", m.x, m.z, 0.45);
  const inside = (t: { x: number; z: number }) => !plan.site || (Math.abs(t.x) <= plan.site.w / 2 && Math.abs(t.z) <= plan.site.d / 2);
  for (const t of plan.trees) if (inside(t)) pen.circle("tree", t.x, t.z, 1.5 * (t.size ?? 1));
  return pen.inks();
}

/** Les lits, à part : on ne les dessine que de près. */
export function drawBeds(plan: Pick<Drawable, "places">, level = 0): Inks {
  const pen = new Pen();
  for (const p of plan.places) {
    if (p.kind !== "tent" && p.level !== level) continue;
    placeBeds(p).forEach((b, i) => {
      const at = toSite(p, b.x, b.z);
      pen.on({ ...at, w: b.length - 0.1, d: 0.68, rot: p.rot + b.turn }).full(i < p.used ? "taken" : "bed");
      const head = -b.length / 2 + 0.12;
      pen.box("pillow", head, head + 0.32, -0.24, 0.24);
    });
  }
  return pen.inks();
}

/** La cellule sous un point du plan : une tente, une salle ou un box de l'étage montré. */
export function placeAt(plan: Pick<SitePlan, "places">, x: number, z: number, level: number, slack = 0): Place | null {
  let best: Place | null = null;
  let near = Infinity;
  for (const p of plan.places) {
    if (p.kind !== "tent" && p.level !== level) continue;
    const [c, s] = [Math.cos(p.rot), Math.sin(p.rot)];
    const [dx, dz] = [x - p.x, z - p.z];
    const off = Math.max(Math.abs(dx * c - dz * s) - p.w / 2, Math.abs(dx * s + dz * c) - p.d / 2);
    if (off <= slack && off < near) [best, near] = [p, off];
  }
  return best;
}

/** Une longueur ronde pour l'échelle graphique : entre `min` et 2,5 fois `min` pixels. */
export function scaleBar(pxPerM: number, min = 70): { metres: number; px: number } {
  for (const metres of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) if (metres * pxPerM >= min) return { metres, px: metres * pxPerM };
  return { metres: 1000, px: 1000 * pxPerM };
}

/** Le pas du quadrillage à cette échelle : jamais des lignes à moins de dix pixels. */
export const gridStep = (pxPerM: number): number => [1, 5, 10, 25, 50, 100].find((m) => m * pxPerM >= 10) ?? 100;

/** Un rectangle tourné, en tracé : le contour d'une sélection. */
export function outline(r: Rect, grow = 0): string {
  const pen = new Pen();
  return pen.on(r).full("wall", -grow).inks().wall as string;
}

/** Où écrire le nom d'un ensemble sans tomber dans un mur : au milieu de son emprise. */
export const labelAt = (r: Rect) => ({ x: r.x, z: r.z, ...extent(r) });
