// Une tente, à ses vraies cotes : la toile (qui s'ouvre), et ce qui reste
// quand on l'ouvre — tapis de sol, mâts, haubans. Un seul gabarit par camp,
// répété par instances.

import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Shape, ShapeGeometry } from "three";
import type { TentModel } from "@/lib/maquette";
import { Batch } from "./batch";
import { MATTER } from "./palette";

type P = readonly [number, number];

/** La coupe d'une tente, de gauche à droite : parois puis toit. */
function profile(t: TentModel): { wall: [P, P]; roof: P[] } {
  const h = t.w / 2;
  if (t.form === "collective") {
    // Tunnel : un arc surbaissé.
    const roof: P[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1 - i / 10);
      roof.push([Math.cos(a) * h, 0.35 + Math.pow(Math.sin(a), 0.82) * (t.ridge - 0.35)]);
    }
    return { wall: [[-h, 0], roof[0]], roof };
  }
  const lean = t.form === "family" ? 0.1 : 0;
  const eave = t.form === "family" ? 0.28 : 0.35;
  const sag = t.form === "family" ? 0.13 : 0.22;
  const roof: P[] = [];
  // Pente légèrement creusée : une toile tendue n'est jamais plane.
  for (let i = 0; i <= 4; i++) {
    const k = i / 4;
    roof.push([-(h + eave) * (1 - k), t.wall - 0.1 + (t.ridge - t.wall + 0.1) * k - sag * 4 * k * (1 - k)]);
  }
  for (let i = 3; i >= 0; i--) roof.push([-roof[i][0], roof[i][1]]);
  return { wall: [[-h, 0], [-h + lean, t.wall]], roof };
}

function strip(points: readonly P[], z0: number, z1: number): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    pos.push(a[0], a[1], z1, b[0], b[1], z0, a[0], a[1], z0, a[0], a[1], z1, b[0], b[1], z1, b[0], b[1], z0);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Un pignon, avec ou sans ouverture. */
function gable(t: TentModel, roof: readonly P[], door: { w: number; h: number } | null): BufferGeometry {
  const h = t.w / 2;
  const top = roof.filter(([x]) => Math.abs(x) < h - 0.02);
  const s = new Shape();
  s.moveTo(-h, 0);
  if (t.form !== "collective") s.lineTo(-h + 0.05, t.wall - 0.05);
  else s.lineTo(-h, 0.35);
  for (const [x, y] of top) s.lineTo(x, y - 0.03);
  if (t.form !== "collective") s.lineTo(h - 0.05, t.wall - 0.05);
  else s.lineTo(h, 0.35);
  s.lineTo(h, 0);
  if (door) {
    s.lineTo(door.w / 2, 0);
    s.lineTo(door.w / 2, door.h);
    s.lineTo(-door.w / 2, door.h);
    s.lineTo(-door.w / 2, 0);
  }
  s.closePath();
  return new ShapeGeometry(s);
}

const CANVAS: Record<TentModel["form"], Color> = { family: MATTER.canvasFamily, collective: MATTER.canvasCollective, marquee: MATTER.canvasMarquee };
const I = new Matrix4();

export function tentCanvas(t: TentModel): BufferGeometry {
  const b = new Batch();
  const { wall, roof } = profile(t);
  const cloth = CANVAS[t.form];
  const shade = cloth.clone().multiplyScalar(0.93);
  const z = t.d / 2;
  const over = t.form === "collective" ? 0 : 0.18;
  const bays = Math.max(1, Math.round(t.d / 5));
  for (let i = 0; i < bays; i++) {
    const a = -z - over + ((2 * z + 2 * over) * i) / bays;
    const e = -z - over + ((2 * z + 2 * over) * (i + 1)) / bays;
    b.add(strip(roof, a, e), I, i % 2 === 0 ? cloth : shade, { ground: 0, reach: 1.4 });
    // Une bande plus sombre à la couture de deux travées.
    if (i > 0) b.add(strip(roof.map(([x, y]): P => [x, y + 0.015]), a - 0.05, a + 0.05), I, MATTER.canvasEdge);
  }
  if (t.form !== "collective") {
    b.add(strip([wall[0], wall[1]], -z, z), I, shade, { ground: 0, reach: 1.4 });
    b.add(strip([[-wall[1][0], wall[1][1]], [-wall[0][0], wall[0][1]]], -z, z), I, shade, { ground: 0, reach: 1.4 });
  } else {
    b.add(strip([[-t.w / 2, 0], roof[0]], -z, z), I, shade);
    b.add(strip([roof[roof.length - 1], [t.w / 2, 0]], -z, z), I, shade);
  }
  const door = t.form === "family" ? { w: 1.1, h: 1.65 } : t.form === "collective" ? { w: 1.8, h: 2.1 } : { w: 3, h: 2.4 };
  b.add(gable(t, roof, door), new Matrix4().makeTranslation(0, 0, z), shade, { ground: 0, reach: 1.4 });
  b.add(gable(t, roof, null), new Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -z), shade, { ground: 0, reach: 1.4 });
  // L'ombre de l'intérieur derrière l'ouverture, et un pan de toile relevé.
  b.box(-door.w / 2, door.w / 2, 0.02, door.h, z - 0.32, z - 0.28, MATTER.canvasDark);
  b.slab(-door.w / 2 - 0.16, door.h / 2, z + 0.12, 0.06, door.h * 0.96, 0.42, cloth, [0, 0.5, 0]);
  if (t.form === "marquee") {
    // Lambrequin et fenêtres souples sur les longs côtés.
    for (const s of [-1, 1]) {
      b.box(s * (t.w / 2 + 0.33) - 0.03, s * (t.w / 2 + 0.33) + 0.03, t.wall - 0.45, t.wall - 0.08, -z, z, MATTER.canvasEdge);
      for (let i = 0; i < bays; i++) {
        const c = -z + ((i + 0.5) * t.d) / bays;
        b.box(s * (t.w / 2 + 0.03) - 0.02, s * (t.w / 2 + 0.03) + 0.02, 0.9, 1.7, c - 0.8, c + 0.8, MATTER.glass);
      }
    }
  }
  return b.build();
}

export function tentFrame(t: TentModel): BufferGeometry {
  const b = new Batch();
  const h = t.w / 2;
  const z = t.d / 2;
  b.box(-h + 0.04, h - 0.04, 0.0, 0.05, -z + 0.04, z - 0.04, MATTER.sheet);
  const { roof } = profile(t);
  const bays = Math.max(1, Math.round(t.d / 5));
  if (t.form === "collective") {
    for (let i = 0; i <= bays; i++) {
      const at = -z + 0.06 + ((t.d - 0.12) * i) / bays;
      for (let k = 0; k + 1 < roof.length; k += 2) {
        const a = roof[k];
        const c = roof[Math.min(roof.length - 1, k + 2)];
        b.bar([a[0] * 0.98, a[1] - 0.05, at], [c[0] * 0.98, c[1] - 0.05, at], 0.035, MATTER.pole);
      }
    }
  } else {
    for (let i = 0; i <= bays; i++) {
      const at = -z + 0.08 + ((t.d - 0.16) * i) / bays;
      if (i === 0 || i === bays || t.form === "marquee") b.bar([0, 0, at], [0, t.ridge - 0.06, at], 0.04, MATTER.pole);
      if (t.form === "marquee") for (const s of [-1, 1]) b.bar([s * (h - 0.05), 0, at], [s * (h - 0.05), t.wall, at], 0.04, MATTER.pole);
    }
    b.bar([0, t.ridge - 0.06, -z + 0.08], [0, t.ridge - 0.06, z - 0.08], 0.035, MATTER.pole);
    // Haubans et sardines.
    const n = Math.max(2, bays + 1);
    for (let i = 0; i < n; i++) {
      const at = -z + (t.d * i) / (n - 1);
      for (const s of [-1, 1]) {
        const reach = t.form === "family" ? 0.95 : 1.7;
        b.bar([s * (h + 0.27), t.wall - 0.1, at], [s * (h + reach), 0.02, at], 0.012, MATTER.rope, 3);
      }
    }
  }
  return b.build();
}
