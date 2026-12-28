// Fusion de géométries : des milliers de petits pavés (murs, fenêtres,
// cabines…) deviennent un seul maillage par matière, donc un seul appel de
// dessin. La couleur voyage dans les sommets, assombrie vers le sol : une
// ombre de contact gratuite, sans calcul d'occlusion.

import { BoxGeometry, BufferAttribute, BufferGeometry, type Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from "three";

const smooth = (t: number) => t * t * (3 - 2 * t);

export interface AddOptions {
  /** Hauteur du sol sous l'objet : les sommets s'assombrissent en s'en approchant. */
  ground?: number;
  /** Hauteur sur laquelle l'assombrissement s'éteint. */
  reach?: number;
}

const BOX = new BoxGeometry(1, 1, 1).toNonIndexed();
const cylinders = new Map<string, BufferGeometry>();
const plain = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
function cylinder(sides: number, taper: number): BufferGeometry {
  const key = `${sides}/${taper}`;
  let g = cylinders.get(key);
  if (!g) cylinders.set(key, (g = plain(taper === 0 ? new ConeGeometry(0.5, 1, sides) : new CylinderGeometry(0.5 * taper, 0.5, 1, sides))));
  return g;
}
const BLOB = plain(new IcosahedronGeometry(0.5, 1));

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const v = new Vector3();
const n = new Vector3();

export class Batch {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];

  /** `frame` : le repère local de l'objet composé (une aile, une cabine) dans le site. */
  constructor(public frame: Matrix4 = new Matrix4()) {}

  get empty() {
    return this.position.length === 0;
  }

  add(geometry: BufferGeometry, local: Matrix4, color: Color, { ground, reach = 2.2 }: AddOptions = {}): this {
    const g = plain(geometry);
    m.multiplyMatrices(this.frame, local);
    const flip = m.determinant() < 0;
    const p = g.getAttribute("position");
    const no = g.getAttribute("normal");
    // Normales : la partie linéaire suffit, les échelles sont compensées ci-dessous.
    const nm = m.clone().invert().transpose();
    for (let i = 0; i < p.count; i++) {
      // Un repère en miroir inverse l'ordre des sommets d'un triangle.
      const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      v.fromBufferAttribute(p, k).applyMatrix4(m);
      n.fromBufferAttribute(no, k).transformDirection(nm);
      this.position.push(v.x, v.y, v.z);
      this.normal.push(n.x, n.y, n.z);
      const shade = ground === undefined ? 1 : 0.72 + 0.28 * smooth(Math.min(1, Math.max(0, (v.y - ground) / reach)));
      this.color.push(color.r * shade, color.g * shade, color.b * shade);
    }
    return this;
  }

  /** Pavé par ses bornes. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: Color, o?: AddOptions): this {
    const local = new Matrix4().makeScale(Math.max(1e-3, x1 - x0), Math.max(1e-3, y1 - y0), Math.max(1e-3, z1 - z0)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return this.add(BOX, local, color, o);
  }

  /** Pavé tourné : centre, dimensions, angles (radians, ordre XYZ). */
  slab(cx: number, cy: number, cz: number, w: number, h: number, d: number, color: Color, rot: [number, number, number] = [0, 0, 0], o?: AddOptions): this {
    const local = new Matrix4().compose(new Vector3(cx, cy, cz), q.setFromEuler(e.set(...rot)), new Vector3(w, h, d)).clone();
    return this.add(BOX, local, color, o);
  }

  /** Cylindre vertical posé à `y0` ; `taper` : rayon du haut sur rayon du bas (0 : cône). */
  tube(cx: number, y0: number, cz: number, r: number, h: number, color: Color, sides = 8, taper = 1, o?: AddOptions): this {
    const local = new Matrix4().makeScale(2 * r, h, 2 * r).setPosition(cx, y0 + h / 2, cz);
    return this.add(cylinder(sides, taper), local, color, o);
  }

  /** Une barre entre deux points. */
  bar(a: [number, number, number], b: [number, number, number], r: number, color: Color, sides = 4): this {
    const from = new Vector3(...a);
    const to = new Vector3(...b);
    const dir = to.clone().sub(from);
    const len = dir.length();
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    const local = new Matrix4().compose(from.add(to).multiplyScalar(0.5), turn, new Vector3(2 * r, len, 2 * r));
    return this.add(cylinder(sides, 1), local, color);
  }

  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: Color, o?: AddOptions): this {
    const local = new Matrix4().makeScale(2 * rx, 2 * ry, 2 * rz).setPosition(cx, cy, cz);
    return this.add(BLOB, local, color, o);
  }

  wheel(local: Matrix4, color: Color): this {
    return this.add(cylinder(12, 1), local, color);
  }

  /** Remplace la couleur des derniers sommets ajoutés par celles d'une géométrie déjà peinte. */
  tint(colors: ArrayLike<number>): this {
    const from = this.color.length - colors.length;
    for (let i = 0; i < colors.length; i++) this.color[from + i] = colors[i];
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.color), 3));
    this.position = [];
    this.normal = [];
    this.color = [];
    return g;
  }
}

/** Le repère d'un rectangle du plan : centre et rotation, sol à `y`. */
export const frameOf = (r: { x: number; z: number; rot?: number }, y = 0) => new Matrix4().makeRotationY(r.rot ?? 0).setPosition(r.x, y, r.z);
