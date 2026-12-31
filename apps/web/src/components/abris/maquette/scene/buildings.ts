// Les bâtiments : murs percés de portes et de fenêtres, galerie à arcades,
// couloir, escalier, toit-terrasse et acrotère ; ou grande salle à voûte.
//
// Tout est rangé PAR NIVEAU : la coupe de la maquette retire les niveaux du
// dessus et l'on regarde dans les salles. Le toit est un niveau de plus.

import { BufferGeometry, type Color, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Path, Shape, ShapeGeometry } from "three";
import { HALL_LOBBY, STOREY_M, toSite, type Hall, type Place, type SitePlan, type Wing } from "@/lib/maquette";
import { Batch, frameOf } from "./batch";
import { MATTER } from "./palette";

export const LEVEL_H = STOREY_M;
const BASE = 0.18;
const T = 0.22;

export interface LevelBatches {
  /** Murs, poteaux, dalles : l'enveloppe, qui s'efface dans la lecture Occupation. */
  shell: Batch;
  /** Vitrages : ils s'éclairent la nuit. */
  glass: Batch;
  /** Sols, cloisons basses, tableaux : ce qu'on voit quand on ouvre. */
  inside: Batch;
}

const level = (): LevelBatches => ({ shell: new Batch(), glass: new Batch(), inside: new Batch() });

interface Opening {
  /** Milieu de l'ouverture le long du mur. */
  at: number;
  w: number;
  sill: number;
  h: number;
  kind: "window" | "door";
}

/** Un mur le long de x, à la profondeur `z`, percé d'ouvertures. */
function wallX(l: LevelBatches, x0: number, x1: number, z: number, y0: number, h: number, color: Color, openings: Opening[], t = T): void {
  const o = { ground: y0, reach: 2.4 };
  let at = x0;
  for (const op of [...openings].sort((a, b) => a.at - b.at)) {
    const [a, b] = [op.at - op.w / 2, op.at + op.w / 2];
    if (a > at) l.shell.box(at, a, y0, y0 + h, z - t / 2, z + t / 2, color, o);
    if (op.sill > 0) l.shell.box(a, b, y0, y0 + op.sill, z - t / 2, z + t / 2, color, o);
    l.shell.box(a, b, y0 + op.sill + op.h, y0 + h, z - t / 2, z + t / 2, color, o);
    if (op.kind === "window") {
      l.glass.box(a, b, y0 + op.sill, y0 + op.sill + op.h, z - 0.03, z + 0.03, MATTER.glass);
      const mid = op.at;
      l.shell.box(mid - 0.035, mid + 0.035, y0 + op.sill, y0 + op.sill + op.h, z - 0.06, z + 0.06, MATTER.frame);
      l.shell.box(a - 0.06, b + 0.06, y0 + op.sill - 0.08, y0 + op.sill, z - t / 2 - 0.07, z + t / 2 + 0.07, MATTER.trim);
    } else {
      l.shell.box(a, b, y0, y0 + op.h, z - 0.04, z + 0.04, MATTER.door);
      l.shell.box(a - 0.06, b + 0.06, y0 + op.h, y0 + op.h + 0.08, z - t / 2 - 0.04, z + t / 2 + 0.04, MATTER.trim);
    }
    at = b;
  }
  if (x1 > at) l.shell.box(at, x1, y0, y0 + h, z - t / 2, z + t / 2, color, o);
}

const arches = new Map<string, BufferGeometry>();
/** Une travée d'arcade : un pan de mur percé d'un arc. */
function arch(bay: number, h: number): BufferGeometry {
  const key = `${bay}/${h}`;
  let g = arches.get(key);
  if (g) return g;
  const s = new Shape();
  s.moveTo(-bay / 2, 0);
  s.lineTo(bay / 2, 0);
  s.lineTo(bay / 2, h);
  s.lineTo(-bay / 2, h);
  s.closePath();
  const hole = new Path();
  const r = bay / 2 - 0.26;
  const rise = Math.min(r, h * 0.36);
  const spring = h - 0.42 - rise;
  hole.moveTo(-r, 0.001);
  hole.lineTo(-r, spring);
  hole.absellipse(0, spring, r, rise, Math.PI, 0, true, 0);
  hole.lineTo(r, 0.001);
  hole.closePath();
  s.holes.push(hole);
  g = new ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false, curveSegments: 7 });
  arches.set(key, g);
  return g;
}

function wing(w: Wing, levels: LevelBatches[], roof: LevelBatches, wall: Color, ground: Color): void {
  const frame = frameOf(w);
  for (const l of [...levels, roof]) for (const b of [l.shell, l.glass, l.inside]) b.frame = frame;
  const [x0, x1, z0, z1] = [-w.w / 2, w.w / 2, -w.d / 2, w.d / 2];
  const rooms0 = x0 + w.stairs;
  const front = w.sides === 1 ? z0 + w.roomD : z1;

  for (let lv = 0; lv < w.levels; lv++) {
    const l = levels[lv];
    const y = BASE + lv * LEVEL_H;
    const h = LEVEL_H - 0.24;
    const color = lv === 0 ? ground : wall;
    // Dalle, et sa rive claire qui marque l'étage en façade.
    l.inside.box(x0, x1, y - 0.24, y, z0, z1, MATTER.floor);
    if (lv > 0) l.shell.box(x0 - 0.07, x1 + 0.07, y - 0.27, y - 0.02, z0 - 0.07, z1 + 0.07, MATTER.trim);
    else l.shell.box(x0 - 0.15, x1 + 0.15, 0, BASE - 0.02, z0 - 0.15, z1 + 0.15, MATTER.plinth);

    const back: Opening[] = [];
    const face: Opening[] = [];
    for (let r = 0; r < w.rooms; r++) {
      const c = rooms0 + (r + 0.5) * w.roomW;
      const span = w.roomW * 0.23;
      for (const s of [-1, 1]) back.push({ at: c + s * span, w: 1.55, sill: 1.0, h: 1.35, kind: "window" });
      face.push({ at: c - w.roomW * 0.32, w: 1.0, sill: 0, h: 2.15, kind: "door" });
      face.push({ at: c + w.roomW * 0.16, w: 2.1, sill: 1.05, h: 1.2, kind: "window" });
    }
    if (w.sides === 1) {
      wallX(l, x0, x1, z0 + T / 2, y, h, color, back);
      wallX(l, rooms0, x1, front - T / 2, y, h, color, face);
      // La galerie : une arcade au rez-de-chaussée, un garde-corps à l'étage.
      const n = w.rooms * 2;
      const bay = w.roomW / 2;
      for (let i = 0; i < n; i++) l.shell.add(arch(bay, h), new Matrix4().makeTranslation(rooms0 + (i + 0.5) * bay, y, z1 - 0.26), color, { ground: y, reach: 2.4 });
      if (lv > 0) {
        l.shell.box(rooms0, x1, y, y + 0.95, z1 - 0.2, z1 - 0.08, color, { ground: y });
        l.shell.box(rooms0, x1, y + 0.95, y + 1.03, z1 - 0.25, z1 - 0.03, MATTER.trim);
      }
      l.shell.box(x1 - T, x1, y, y + h, z0, front, color, { ground: y });
      if (w.stairs === 0) l.shell.box(x0, x0 + T, y, y + h, z0, front, color, { ground: y });
    } else {
      wallX(l, x0, x1, z0 + T / 2, y, h, color, back);
      wallX(l, x0, x1, z1 - T / 2, y, h, color, back);
      const inner = (z: number) => {
        const doors = Array.from({ length: w.rooms }, (_, r): Opening => ({ at: rooms0 + (r + 0.5) * w.roomW, w: 0.95, sill: 0, h: 2.1, kind: "door" }));
        wallX({ ...l, shell: l.inside }, rooms0, x1, z, y, h, MATTER.lime, doors, 0.14);
      };
      inner(-w.walk / 2);
      inner(w.walk / 2);
      for (const x of [x0 + T / 2, x1 - T / 2]) {
        l.shell.box(x - T / 2, x + T / 2, y, y + h, z0, -0.7, color, { ground: y });
        l.shell.box(x - T / 2, x + T / 2, y, y + h, 0.7, z1, color, { ground: y });
        l.shell.box(x - T / 2, x + T / 2, y + 2.2, y + h, -0.7, 0.7, color);
        l.glass.box(x - 0.04, x + 0.04, y + (lv === 0 ? 0 : 0.9), y + 2.2, -0.7, 0.7, MATTER.glass);
      }
    }
    // Cloisons entre salles, et le tableau d'une salle de classe.
    for (let r = 0; r <= w.rooms; r++) {
      const x = rooms0 + r * w.roomW;
      if (r === w.rooms) break;
      const sides: [number, number][] = w.sides === 1 ? [[z0 + T, front - T]] : [[z0 + T, -w.walk / 2], [w.walk / 2, z1 - T]];
      for (const [a, b] of sides) {
        if (r > 0 || w.stairs > 0) l.inside.box(x - 0.07, x + 0.07, y, y + h, a, b, MATTER.lime, { ground: y });
        if (w.sides === 1) l.inside.box(x + 0.09, x + 0.14, y + 0.95, y + 2.1, (a + b) / 2 - 1.6, (a + b) / 2 + 1.6, MATTER.board);
      }
    }
    // La cage d'escalier : deux volées et leurs murs.
    if (w.stairs > 0) {
      const sx1 = rooms0 - 0.1;
      l.shell.box(x0, x0 + T, y, y + h, z0, z1, color, { ground: y });
      if (w.sides === 1) l.shell.box(x0, sx1 - 1.4, y, y + h, z1 - T, z1, color, { ground: y });
      for (let i = 0; i < 9; i++) {
        l.inside.box(x0 + T, x0 + T + 1.4, y, y + ((i + 1) * LEVEL_H) / 18, z1 - 1.6 - i * 0.3, z1 - 1.3 - i * 0.3, MATTER.slab);
        l.inside.box(x0 + T + 1.6, sx1, y, y + LEVEL_H / 2 + ((i + 1) * LEVEL_H) / 18, z1 - 4.4 + i * 0.3, z1 - 4.1 + i * 0.3, MATTER.slab);
      }
    }
  }

  // Le toit-terrasse : dalle, acrotère coiffé de tuiles vertes, citernes, panneaux.
  const top = BASE + w.levels * LEVEL_H - 0.24;
  const r = roof.shell;
  r.box(x0 - 0.12, x1 + 0.12, top, top + 0.26, z0 - 0.12, z1 + 0.12, MATTER.trim);
  r.box(x0 + 0.1, x1 - 0.1, top + 0.26, top + 0.3, z0 + 0.1, z1 - 0.1, MATTER.roof);
  const rim = (a: number, b: number, c: number, d: number) => {
    r.box(a, b, top + 0.26, top + 0.95, c, d, wall, { ground: top, reach: 0.9 });
    r.box(a - 0.07, b + 0.07, top + 0.95, top + 1.06, c - 0.07, d + 0.07, MATTER.tile);
  };
  rim(x0 - 0.06, x1 + 0.06, z0 - 0.06, z0 + 0.16);
  rim(x0 - 0.06, x1 + 0.06, z1 - 0.16, z1 + 0.06);
  rim(x0 - 0.06, x0 + 0.16, z0 + 0.16, z1 - 0.16);
  rim(x1 - 0.16, x1 + 0.06, z0 + 0.16, z1 - 0.16);
  if (w.stairs > 0) {
    r.box(x0 + 0.3, x0 + w.stairs, top + 0.3, top + 2.7, z0 + 1, z0 + 4.4, wall, { ground: top });
    r.box(x0 + 0.2, x0 + w.stairs + 0.1, top + 2.7, top + 2.85, z0 + 0.9, z0 + 4.5, MATTER.trim);
  }
  const free = x1 - rooms0;
  for (let i = 0; i < Math.min(6, Math.max(1, Math.round(free / 14))); i++) {
    const cx = rooms0 + 3 + i * 14;
    if (cx + 3 > x1) break;
    r.tube(cx, top + 0.5, z0 + 1.7, 0.6, 1.2, MATTER.white, 14, 1, { ground: top });
    r.box(cx - 0.7, cx + 0.7, top + 0.3, top + 0.5, z0 + 1.0, z0 + 2.4, MATTER.slab);
    if (cx + 5.5 < x1) for (let k = 0; k < 3; k++) r.slab(cx + 2.4 + k * 1.25, top + 0.85, z0 + 2.1, 1.1, 0.06, 1.9, MATTER.dark, [0.5, 0, 0]);
  }
}

/** Une nappe voûtée le long de x. */
function vault(w: number, d: number, eaves: number, crown: number, steps = 18): BufferGeometry {
  const pos: number[] = [];
  const y = (z: number) => {
    const k = (2 * z) / d;
    return eaves + (crown - eaves) * Math.sqrt(Math.max(0, 1 - k * k)) * 0.35 + (crown - eaves) * 0.65 * (1 - k * k);
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [-d / 2 + (d * i) / steps, -d / 2 + (d * (i + 1)) / steps];
    pos.push(-w / 2, y(a), a, w / 2, y(b), b, w / 2, y(a), a, -w / 2, y(a), a, -w / 2, y(b), b, w / 2, y(b), b);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function gableEnd(d: number, eaves: number, crown: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-d / 2, eaves);
  for (let i = 1; i < 18; i++) {
    const k = -1 + (2 * i) / 18;
    s.lineTo((k * d) / 2, eaves + (crown - eaves) * Math.sqrt(1 - k * k) * 0.35 + (crown - eaves) * 0.65 * (1 - k * k));
  }
  s.lineTo(d / 2, eaves);
  s.closePath();
  return new ShapeGeometry(s);
}

function hall(h: Hall, l: LevelBatches, roof: LevelBatches, plain: boolean): void {
  const frame = frameOf(h);
  for (const b of [l.shell, l.glass, l.inside, roof.shell, roof.glass]) b.frame = frame;
  const [x0, x1, z0, z1] = [-h.w / 2, h.w / 2, -h.d / 2, h.d / 2];
  l.inside.box(x0, x1, 0.02, BASE, z0, z1, MATTER.floor);
  if (plain) return;
  const o = { ground: 0, reach: 3 };
  const low = 1.5;
  const bays = Math.max(2, Math.round(h.w / 6.2));
  const step = h.w / bays;
  // Soubassement maçonné, bardage, bandeau vitré sous l'égout.
  for (const z of [z0, z1]) {
    const south = z === z1;
    const gap = south ? 3.2 : 0;
    const run = (a: number, b: number) => {
      l.shell.box(a, b, 0, low, z - 0.16, z + 0.16, MATTER.sand, o);
      l.shell.box(a, b, low, h.eaves - 1.35, z - 0.1, z + 0.1, MATTER.cladding, o);
      l.shell.box(a, b, h.eaves - 0.25, h.eaves, z - 0.14, z + 0.14, MATTER.trim);
      l.glass.box(a, b, h.eaves - 1.35, h.eaves - 0.25, z - 0.05, z + 0.05, MATTER.glass);
    };
    if (gap) {
      run(x0, -gap / 2);
      run(gap / 2, x1);
      l.shell.box(-gap / 2, gap / 2, 2.6, h.eaves, z - 0.1, z + 0.1, MATTER.cladding);
    } else run(x0, x1);
    for (let i = 0; i <= bays; i++) {
      const x = x0 + i * step;
      if (gap && Math.abs(x) < gap / 2 + 0.3) continue;
      l.shell.box(x - 0.17, x + 0.17, 0, h.eaves, z - 0.26, z + 0.26, MATTER.metal, o);
    }
  }
  const end = gableEnd(h.d, h.eaves, h.crown - 0.06);
  for (const s of [-1, 1]) {
    const x = s * (h.w / 2);
    l.shell.box(x - 0.16, x + 0.16, 0, low, z0, z1, MATTER.sand, o);
    l.shell.box(x - 0.1, x + 0.1, low, h.eaves, z0, z1, MATTER.cladding, o);
    // Deux portes de secours par pignon.
    for (const z of [-h.d * 0.28, h.d * 0.28]) l.shell.box(x - 0.2, x + 0.2, 0.1, 2.3, z - 0.95, z + 0.95, MATTER.door);
    roof.shell.add(end, new Matrix4().makeRotationY(s * (Math.PI / 2)).setPosition(x, 0, 0), MATTER.cladding);
    roof.shell.add(end, new Matrix4().makeRotationY(-s * (Math.PI / 2)).setPosition(x - s * 0.02, 0, 0), MATTER.cladding);
  }
  // La voûte, une travée sur trois translucide, et ses arcs qui restent quand on l'ouvre.
  for (let i = 0; i < bays; i++) {
    const cx = x0 + (i + 0.5) * step;
    const sky = i % 3 === 1;
    const over = 0.7;
    (sky ? roof.glass : roof.shell).add(vault(step - 0.02, h.d + over, h.eaves - 0.05, h.crown), new Matrix4().makeTranslation(cx, 0, 0), sky ? MATTER.cladding : MATTER.trim);
  }
  for (let i = 0; i <= bays; i++) {
    const x = Math.min(x1 - 0.12, Math.max(x0 + 0.12, x0 + i * step));
    let prev: [number, number, number] | null = null;
    for (let k = 0; k <= 10; k++) {
      const u = -1 + (2 * k) / 10;
      const y = h.eaves + (h.crown - h.eaves) * (Math.sqrt(1 - u * u) * 0.35 + 0.65 * (1 - u * u)) - 0.18;
      const p: [number, number, number] = [x, y, (u * h.d) / 2];
      if (prev) l.inside.bar(prev, p, 0.09, MATTER.metal, 4);
      prev = p;
    }
    // Un joint debout sur la toiture, au droit de chaque arc.
    roof.shell.add(vault(0.14, h.d + 0.72, h.eaves - 0.02, h.crown + 0.05), new Matrix4().makeTranslation(x, 0, 0), MATTER.metal);
  }
  // Le hall d'entrée : un volume bas vitré, son auvent.
  const lw = Math.min(16, h.w * 0.45);
  const [a, b] = [z1 + 0.1, z1 + HALL_LOBBY - 1.6];
  l.inside.box(-lw / 2, lw / 2, 0.02, BASE, a, b, MATTER.floor);
  for (const s of [-1, 1]) l.shell.box(s * (lw / 2) - 0.12, s * (lw / 2) + 0.12, 0, 3.4, a, b, MATTER.sand, o);
  const n = Math.max(3, Math.round(lw / 2.6));
  for (let i = 0; i < n; i++) {
    const [p, q] = [-lw / 2 + (lw * i) / n, -lw / 2 + (lw * (i + 1)) / n];
    l.glass.box(p + 0.08, q - 0.08, 0.25, 2.8, b - 0.05, b + 0.05, MATTER.glass);
    l.shell.box(q - 0.09, q + 0.09, 0, 2.95, b - 0.12, b + 0.12, MATTER.metal);
  }
  l.shell.box(-lw / 2, lw / 2, 2.8, 3.4, b - 0.12, b + 0.12, MATTER.sand);
  roof.shell.box(-lw / 2 - 0.3, lw / 2 + 0.3, 3.4, 3.65, a, b + 1.5, MATTER.trim);
  for (const s of [-1, 1]) l.shell.tube(s * (lw / 2 - 0.4), 0, b + 1.2, 0.11, 3.4, MATTER.metal, 8);
}

/** Les cloisons basses des box d'une grande salle : on voit par-dessus, on s'isole derrière. */
function partitions(plan: SitePlan, l: LevelBatches): void {
  const h = 1.45;
  for (const p of plan.places) {
    if (p.kind !== "bay") continue;
    l.inside.frame = frameOf(p);
    const [x0, x1, z0, z1] = [-p.w / 2 - 0.2, p.w / 2 + 0.2, -p.d / 2, p.d / 2];
    const y = BASE;
    for (const x of [x0, x1]) l.inside.box(x - 0.03, x + 0.03, y, y + h, z0, z1, MATTER.cladding, { ground: y, reach: 1.2 });
    l.inside.box(x0, -0.6, y, y + h, z0 - 0.03, z0 + 0.03, MATTER.cladding, { ground: y, reach: 1.2 });
    l.inside.box(0.6, x1, y, y + h, z0 - 0.03, z0 + 0.03, MATTER.cladding, { ground: y, reach: 1.2 });
  }
}

const WALLS: Record<string, { wall: Color; ground: Color }> = {
  ecole: { wall: MATTER.ochre, ground: MATTER.ochre },
  college: { wall: MATTER.sand, ground: MATTER.rose },
  lycee: { wall: MATTER.lime, ground: MATTER.rose },
  dedie: { wall: MATTER.lime, ground: MATTER.sand },
};

export function buildings(plan: SitePlan): { levels: LevelBatches[]; roof: LevelBatches } {
  const levels = Array.from({ length: plan.levels }, level);
  const roof = level();
  // Une aile à galerie est un établissement scolaire, une aile à couloir un foyer : un plan composé peut avoir les deux.
  const school = WALLS[plan.building ?? ""] && plan.building !== "dedie" ? WALLS[plan.building as string] : WALLS.ecole;
  for (const w of plan.wings) {
    const paint = w.sides === 2 ? WALLS.dedie : school;
    wing(w, levels, roof, paint.wall, paint.ground);
  }
  for (const h of plan.halls) hall(h, levels[0], roof, plan.form === "unknown");
  if (plan.halls.length > 0) partitions(plan, levels[0]);
  return { levels, roof };
}

/** L'enveloppe d'un abri dont le type n'est pas renseigné : un volume, rien de plus. */
export function ghostShell(plan: SitePlan): { faces: Batch; edges: Batch } {
  const faces = new Batch();
  const edges = new Batch();
  for (const h of plan.halls) {
    const [x, z, t] = [h.w / 2, h.d / 2, h.eaves];
    faces.frame = frameOf(h);
    edges.frame = faces.frame;
    faces.box(-x, x, 0.05, t, -z, z, MATTER.white);
    for (const y of [0.05, t]) {
      edges.bar([-x, y, -z], [x, y, -z], 0.06, MATTER.metal);
      edges.bar([-x, y, z], [x, y, z], 0.06, MATTER.metal);
      edges.bar([-x, y, -z], [-x, y, z], 0.06, MATTER.metal);
      edges.bar([x, y, -z], [x, y, z], 0.06, MATTER.metal);
    }
    for (const a of [-x, x]) for (const b of [-z, z]) edges.bar([a, 0, b], [a, t, b], 0.06, MATTER.metal);
  }
  return { faces, edges };
}

/** L'altitude du sol d'une tente, d'une salle ou d'un box. */
export const floorOf = (p: Pick<Place, "kind" | "level">) => (p.kind === "tent" ? 0.05 : BASE + p.level * LEVEL_H);
/** La hauteur d'une cellule : ce qu'on vise du pointeur, ce qu'entoure la désignation. */
export const heightOf = (plan: SitePlan, p: Place) => (p.kind === "tent" ? (plan.tentModels[p.model ?? 0]?.ridge ?? 2.5) : p.kind === "room" ? LEVEL_H - 0.2 : 2.4);

/** Le terrain de sport : pelouse, tracés, cages, et une tribune à gradins. */
export function pitch(b: Batch, plan: SitePlan): void {
  const p = plan.pitch;
  if (!p) return;
  b.frame = frameOf(p, 0.02);
  const [x, z] = [p.w / 2, p.d / 2];
  b.box(-x - 2.5, x + 2.5, 0, 0.04, -z - 2.5, z + 2.5, MATTER.rose);
  for (let i = 0; i < 8; i++) b.box(-x + (i * p.w) / 8, -x + ((i + 1) * p.w) / 8, 0.04, 0.07, -z, z, i % 2 ? MATTER.turf : MATTER.leaf);
  const line = (x0: number, x1: number, z0: number, z1: number) => b.box(x0, x1, 0.07, 0.085, z0, z1, MATTER.line);
  const e = 0.09;
  line(-x + 0.6, x - 0.6, -z + 0.6, -z + 0.6 + e * 2);
  line(-x + 0.6, x - 0.6, z - 0.6 - e * 2, z - 0.6);
  for (const at of [-x + 0.6, -e, x - 0.6 - 2 * e]) line(at, at + 2 * e, -z + 0.6, z - 0.6);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    b.slab(Math.cos(a) * 5, 0.078, Math.sin(a) * 5, 0.18, 0.015, 1.16, MATTER.line, [0, -a, 0]);
  }
  for (const s of [-1, 1]) {
    const g = s * (x - 0.7);
    for (const k of [-1, 1]) {
      line(Math.min(g, g - s * 8), Math.max(g, g - s * 8), k * 9 - e, k * 9 + e);
      b.bar([g, 0.05, k * 3], [g, 2.4, k * 3], 0.07, MATTER.white, 6);
      b.bar([g, 2.4, k * 3], [g + s * 1.2, 0.05, k * 3], 0.03, MATTER.metal, 3);
    }
    line(Math.min(g - s * 8, g - s * 8 + e * 2), Math.max(g - s * 8, g - s * 8 + e * 2), -9, 9);
    b.bar([g, 2.4, -3], [g, 2.4, 3], 0.07, MATTER.white, 6);
  }
  // La tribune, du côté est : cinq gradins.
  for (let i = 0; i < 5; i++) {
    const at = z + 2.7 + i * 0.75;
    b.box(-16, 16, 0, 0.45 + i * 0.42, at, at + 0.75, i % 2 ? MATTER.slab : MATTER.cladding, { ground: 0, reach: 1.6 });
  }
}

/** Où regarde la façade d'une aile : sert à poser les étiquettes. */
export const wingFront = (w: Wing) => toSite(w, 0, w.d / 2 + 1);
