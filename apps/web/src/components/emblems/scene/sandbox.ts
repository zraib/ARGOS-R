// Simulation — le bac à sable : un cube de verre, un relief, un panache qui
// monte et dérive sous le vent, et l'anneau d'orbite qui tient l'heure du scénario.

import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Object3D,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { SANDBOX } from "../model";
import { type Kit, type Model, TONE } from "./kit";

const PUFFS = 9;

/** Relief à facettes : la grille d'altitudes, plus une jupe qui le ferme jusqu'au fond du cube. */
function terrainGeometry(): BufferGeometry {
  const { half, base, heights } = SANDBOX.terrain;
  const n = heights.length;
  const at = (k: number) => -half + (k / (n - 1)) * 2 * half;
  const y = (j: number, i: number) => base + heights[j][i];
  const v: number[] = [];
  const tri = (...p: number[]) => v.push(...p);
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const [x0, x1, z0, z1] = [at(i), at(i + 1), at(j), at(j + 1)];
      tri(x0, y(j, i), z0, x0, y(j + 1, i), z1, x1, y(j + 1, i + 1), z1);
      tri(x0, y(j, i), z0, x1, y(j + 1, i + 1), z1, x1, y(j, i + 1), z0);
    }
  }
  for (let k = 0; k < n - 1; k++) {
    const [a, b] = [at(k), at(k + 1)];
    // avant (z = +half), arrière, droite (x = +half), gauche
    tri(a, 0, half, b, 0, half, b, y(n - 1, k + 1), half, a, 0, half, b, y(n - 1, k + 1), half, a, y(n - 1, k), half);
    tri(b, 0, -half, a, 0, -half, a, y(0, k), -half, b, 0, -half, a, y(0, k), -half, b, y(0, k + 1), -half);
    tri(half, 0, b, half, 0, a, half, y(k, n - 1), a, half, 0, b, half, y(k, n - 1), a, half, y(k + 1, n - 1), b);
    tri(-half, 0, a, -half, 0, b, -half, y(k + 1, 0), b, -half, 0, a, -half, y(k + 1, 0), b, -half, y(k, 0), a);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(v, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildSandbox(kit: Kit, parent: Group): Model {
  const { half, lift, edge, plume, orbit } = SANDBOX;
  const y0 = lift;
  const y1 = lift + half * 2;

  // Tout ce que contient le cube flotte d'un bloc au-dessus du socle.
  const cube = new Group();
  parent.add(cube);

  kit.mesh(cube, kit.own(terrainGeometry()), kit.matte(TONE.hi, { flat: true }), "both").position.y = y0;
  const vent = kit.mesh(cube, kit.own(new SphereGeometry(0.05, 16, 12)), kit.plain(TONE.warn));
  vent.position.set(plume.x, y0 + plume.y, plume.z);

  const puffs = kit.own(new InstancedMesh(kit.own(new IcosahedronGeometry(1, 0)), kit.matte(TONE.section, { glow: 0.45, flat: true }), PUFFS));
  puffs.instanceMatrix.setUsage(DynamicDrawUsage);
  puffs.frustumCulled = false;
  cube.add(puffs);
  const puff = new Object3D();

  // Arêtes : douze baguettes, plus lisibles à cette taille qu'un fil d'un pixel.
  const frame = kit.matte(TONE.section, { glow: 0.55 });
  const e = edge / 2;
  for (const a of [-half, half]) {
    for (const b of [y0, y1]) {
      kit.box(cube, { x0: -half - e, x1: half + e, y0: b - e, y1: b + e, z0: a - e, z1: a + e }, frame, "none");
      kit.box(cube, { x0: a - e, x1: a + e, y0: b - e, y1: b + e, z0: -half - e, z1: half + e }, frame, "none");
    }
    for (const b of [-half, half]) {
      kit.box(cube, { x0: a - e, x1: a + e, y0, y1, z0: b - e, z1: b + e }, frame, "none");
    }
  }
  // Verre : six faces à peine teintées, et un fond un peu plus dense.
  kit.box(cube, { x0: -half, x1: half, y0, y1, z0: -half, z1: half }, kit.plain(TONE.section, { opacity: 0.075, side: DoubleSide }), "none").renderOrder = 3;
  kit.box(cube, { x0: -half, x1: half, y0: y0 - 0.004, y1: y0, z0: -half, z1: half }, kit.plain(TONE.section, { opacity: 0.2 }), "none").renderOrder = 1;

  // Orbite : l'anneau est basculé une fois pour toutes ; son plan oscille autour de la verticale.
  const precession = new Group();
  parent.add(precession);
  const plane = new Group();
  plane.position.y = orbit.y;
  plane.rotation.set(orbit.tiltX, 0, orbit.tiltZ);
  precession.add(plane);
  const ring = kit.mesh(plane, kit.own(new TorusGeometry(orbit.radius, orbit.tube, 8, 120)), kit.plain(TONE.section));
  ring.rotation.x = Math.PI / 2;
  const bead = kit.mesh(plane, kit.own(new SphereGeometry(orbit.bead, 20, 14)), kit.matte(TONE.section, { glow: 0.6 }));

  return {
    update(t, energy) {
      cube.position.y = Math.sin(t * 0.8) * 0.018;
      for (let k = 0; k < PUFFS; k++) {
        const p = (t * 0.1 + k / PUFFS) % 1;
        const swell = Math.min(1, p / 0.12) * Math.min(1, (1 - p) / 0.2);
        const wobble = 0.035 * p * (1 + 0.6 * energy);
        puff.position.set(
          plume.x - plume.drift * p ** 1.4 + Math.sin(k * 2.4 + t * 0.9) * wobble,
          y0 + plume.y + plume.rise * p,
          plume.z - 0.08 * p + Math.cos(k * 1.7 + t * 0.7) * wobble,
        );
        puff.scale.setScalar((plume.from + (plume.to - plume.from) * p) * swell);
        puff.rotation.set(k * 1.3 + t * 0.3, k * 2.1 + t * 0.2, 0);
        puff.updateMatrix();
        puffs.setMatrixAt(k, puff.matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;

      const phi = orbit.beadAt + t * 0.5;
      bead.position.set(orbit.radius * Math.cos(phi), 0, orbit.radius * Math.sin(phi));
      precession.rotation.y = Math.sin(t * 0.22) * 0.28;
    },
  };
}
