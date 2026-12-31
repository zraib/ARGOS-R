// Le terrain : le site à plat, le relief qui se lève autour, et la tranche de
// terre coupée net sur les bords — le socle de la maquette.

import { BufferAttribute, BufferGeometry, Color } from "three";
import type { SitePlan } from "@/lib/maquette";
import { Batch, frameOf } from "./batch";
import { MATTER } from "./palette";

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ease = (t: number) => t * t * (3 - 2 * t);
/** Bruit de valeur, deux octaves : assez pour un relief de maquette. */
function noise(x: number, z: number): number {
  const at = (px: number, pz: number) => {
    const [ix, iz] = [Math.floor(px), Math.floor(pz)];
    const [fx, fz] = [ease(px - ix), ease(pz - iz)];
    const a = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * fx;
    const b = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * fx;
    return a + (b - a) * fz;
  };
  return at(x, z) * 0.68 + at(x * 2.3 + 9.1, z * 2.3 + 3.7) * 0.32;
}

export interface Terrain {
  geometry: BufferGeometry;
  /** Demi-largeurs du socle, et l'altitude du terrain en un point. */
  half: { x: number; z: number };
  heightAt: (x: number, z: number) => number;
  depth: number;
}

export function terrain(plan: SitePlan): Terrain {
  const pad = Math.min(26, Math.max(9, (plan.site.w + plan.site.d) * 0.062));
  const half = { x: plan.site.w / 2 + pad, z: plan.site.d / 2 + pad };
  const depth = Math.max(2.2, (half.x + half.z) * 0.032);
  const amp = Math.min(11, pad * 0.42);
  const heightAt = (x: number, z: number) => {
    const out = Math.hypot(Math.max(0, Math.abs(x) - plan.site.w / 2 - 1.2), Math.max(0, Math.abs(z) - plan.site.d / 2 - 1.2));
    if (out <= 0) return 0;
    // Le sud reste bas : la route y arrive et la vue y entre. Le nord monte.
    const north = Math.min(1, Math.max(0.05, 0.5 - z / (2 * half.z)));
    const road = Math.min(1, Math.max(0, (Math.abs(x - plan.gateX) - 3.5) / 5));
    const k = ease(Math.min(1, out / pad));
    return k * amp * (0.15 + 0.95 * noise(x * 0.055 + 3, z * 0.055 + 7)) * north * (z > 0 ? road : 1);
  };

  // Le maillage suit l'enceinte : ses bords tombent sur une ligne, sans dents de scie.
  const pos: number[] = [];
  const col: number[] = [];
  const tone = new Color();
  const push = (x: number, y: number, z: number, c: Color, shade = 1) => {
    pos.push(x, y, z);
    col.push(c.r * shade, c.g * shade, c.b * shade);
  };
  const lines = (outer: number, inner: number) => {
    const rim = Math.max(3, Math.round((outer - inner) / 3));
    const mid = Math.min(40, Math.max(6, Math.round(inner / 2.4)));
    const edge = Array.from({ length: rim }, (_, i) => -outer + ((outer - inner) * i) / rim);
    return [...edge, ...Array.from({ length: mid + 1 }, (_, i) => -inner + (2 * inner * i) / mid), ...edge.map((v) => -v).reverse()];
  };
  const xs = lines(half.x, plan.site.w / 2);
  const zs = lines(half.z, plan.site.d / 2);
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < zs.length; j++) {
      const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
      const tris = (i + j) % 2 === 0 ? [[x0, z0, x0, z1, x1, z0], [x1, z0, x0, z1, x1, z1]] : [[x0, z0, x0, z1, x1, z1], [x0, z0, x1, z1, x1, z0]];
      for (const [ax, az, bx, bz, cx, cz] of tris) {
        const mx = (ax + bx + cx) / 3;
        const mz = (az + bz + cz) / 3;
        const h = heightAt(mx, mz);
        const k = noise(mx * 0.09 + 20, mz * 0.09 + 4);
        const inside = Math.abs(mx) < plan.site.w / 2 && Math.abs(mz) < plan.site.d / 2;
        if (inside) tone.copy(MATTER.earth).lerp(MATTER.path, k * 0.35);
        else tone.copy(MATTER.earthDry).lerp(MATTER.scrub, Math.max(0, k - 0.42) * 1.5).lerp(MATTER.rock, Math.min(0.75, h / 9));
        tone.multiplyScalar(0.96 + hash(mx, mz) * 0.07);
        push(ax, heightAt(ax, az), az, tone);
        push(bx, heightAt(bx, bz), bz, tone);
        push(cx, heightAt(cx, cz), cz, tone);
      }
    }
  }
  // La tranche : quatre flancs, deux strates.
  const side = (ax: number, az: number, bx: number, bz: number) => {
    const [ha, hb] = [heightAt(ax, az), heightAt(bx, bz)];
    const cut = -depth * 0.38;
    const band = (ta: number, tb: number, u: number, c: Color) => {
      push(ax, ta, az, c);
      push(ax, u, az, c, 0.86);
      push(bx, u, bz, c, 0.86);
      push(ax, ta, az, c);
      push(bx, u, bz, c, 0.86);
      push(bx, tb, bz, c);
    };
    band(ha, hb, cut, MATTER.strata);
    band(cut, cut, -depth, MATTER.plinth);
  };
  for (let i = 0; i + 1 < xs.length; i++) {
    side(xs[i], half.z, xs[i + 1], half.z);
    side(xs[i + 1], -half.z, xs[i], -half.z);
  }
  for (let i = 0; i + 1 < zs.length; i++) {
    side(-half.x, zs[i], -half.x, zs[i + 1]);
    side(half.x, zs[i + 1], half.x, zs[i]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  geometry.computeVertexNormals();
  return { geometry, half, heightAt, depth };
}

/** Routes, allées, cour : des nappes posées à quelques centimètres du sol. */
export function paths(b: Batch, plan: SitePlan, t: Terrain): void {
  const flat = (r: { x: number; z: number; w: number; d: number; rot?: number }, y: number, c: Color) => {
    b.frame = frameOf(r);
    b.box(-r.w / 2, r.w / 2, 0, y, -r.d / 2, r.d / 2, c);
  };
  plan.paved.forEach((r, i) => flat(r, 0.03 + (i % 6) * 0.004, MATTER.paving));
  // L'allée entre deux rangs de tentes.
  for (const g of plan.groups) if (g.lane > 0) flat({ x: g.x, z: g.z, w: g.w + 1.6, d: g.lane - 0.8, rot: g.rot }, 0.055, MATTER.path);
  // Un plan composé peut croiser beaucoup de voies : chacune à sa hauteur, sans monter plus haut qu'un trottoir.
  const carriage = (r: { w: number; d: number }, i: number) => (plan.composed ? Math.min(r.w, r.d) >= 3 : i === 0);
  plan.roads.forEach((r, i) => flat(r, 0.075 + (i % 10) * 0.012, carriage(r, i) ? MATTER.road : MATTER.path));
  // La route d'accès jusqu'au bord du socle.
  const z0 = plan.site.d / 2 - 0.5;
  flat({ x: plan.gateX, z: (z0 + t.half.z) / 2, w: 5, d: t.half.z - z0 }, 0.075, MATTER.road);
  for (let z = z0 + 2; z < t.half.z - 2; z += 3.4) flat({ x: plan.gateX, z, w: 0.16, d: 1.5 }, 0.1, MATTER.line);
}
