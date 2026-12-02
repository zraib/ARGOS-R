// Capacité — un camp de base : le bloc hospitalier et sa croix, la tente
// d'accueil, les caisses de dotation, l'aire de poser.

import { BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, type MeshBasicMaterial, RingGeometry } from "three";
import { CAMP, VIEW } from "../model";
import { type Kit, type Model, TONE } from "./kit";

function triangles(vertices: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Prisme de la tente : deux pans, deux pignons, pas de fond. */
function tentGeometry(): BufferGeometry {
  const { x0, x1, z0, z1, height: h } = CAMP.tent;
  const xm = (x0 + x1) / 2;
  // Un triangle par ligne : pignon avant, pignon arrière, puis les deux pans.
  return triangles([
    x0, 0, z1,  x1, 0, z1,  xm, h, z1,
    x1, 0, z0,  x0, 0, z0,  xm, h, z0,
    x1, 0, z1,  x1, 0, z0,  xm, h, z0,
    x1, 0, z1,  xm, h, z0,  xm, h, z1,
    x0, 0, z0,  x0, 0, z1,  xm, h, z1,
    x0, 0, z0,  xm, h, z1,  xm, h, z0,
  ]);
}

export function buildCamp(kit: Kit, parent: Group): Model {
  const { hospital, roof, cross, windows, tent, crates, crateTop, helipad, flag } = CAMP;
  const accent = kit.matte(TONE.section, { glow: 0.3 });

  // Hôpital : un bloc clair, sa dalle de toit, la croix en façade, deux baies.
  kit.box(parent, hospital, kit.matte(TONE.hi));
  kit.box(parent, roof, kit.matte(TONE.soft));
  const proud = 0.014;
  kit.box(parent, { x0: cross.x - cross.arm, x1: cross.x + cross.arm, y0: cross.y - cross.bar, y1: cross.y + cross.bar, z0: hospital.z1, z1: hospital.z1 + proud }, accent, "none");
  kit.box(parent, { x0: cross.x - cross.bar, x1: cross.x + cross.bar, y0: cross.y - cross.arm, y1: cross.y + cross.arm, z0: hospital.z1, z1: hospital.z1 + proud }, accent, "none");
  const pane = kit.matte(TONE.glass);
  for (const z of windows.z) {
    kit.box(parent, { x0: hospital.x1, x1: hospital.x1 + 0.01, y0: windows.y0, y1: windows.y1, z0: z - windows.width / 2, z1: z + windows.width / 2 }, pane, "none");
  }

  // Tente : à la couleur de la section, c'est l'accent de la maquette.
  kit.mesh(parent, kit.own(tentGeometry()), accent, "both");
  const xm = (tent.x0 + tent.x1) / 2;
  const zd = tent.z1 + 0.006;
  kit.mesh(parent, kit.own(triangles([xm - tent.door.half, 0, zd, xm + tent.door.half, 0, zd, xm, tent.door.height, zd])), kit.matte(TONE.low));

  // Caisses : deux neutres, une troisième posée dessus.
  const crate = kit.matte(TONE.mid);
  for (const c of crates) kit.box(parent, c, crate);
  kit.box(parent, crateTop, accent);

  // Aire de poser : un cercle et son H peints au sol, plus une onde qui la balise.
  const paint = accent;
  const ring = kit.mesh(parent, kit.own(new RingGeometry(helipad.radius - helipad.width, helipad.radius, 56)), paint, "receive");
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(helipad.x, 0.004, helipad.z);
  const leg = helipad.h * 0.62;
  const half = helipad.width / 2;
  for (const side of [-1, 1]) {
    kit.box(parent, { x0: helipad.x + side * leg - half, x1: helipad.x + side * leg + half, y0: 0, y1: 0.005, z0: helipad.z - helipad.h, z1: helipad.z + helipad.h }, paint, "receive");
  }
  kit.box(parent, { x0: helipad.x - leg, x1: helipad.x + leg, y0: 0, y1: 0.005, z0: helipad.z - half, z1: helipad.z + half }, paint, "receive");
  const pingMaterial: MeshBasicMaterial = kit.plain(TONE.hi, { opacity: 0.6 });
  const ping = kit.mesh(parent, kit.own(new RingGeometry(0.84, 1, 48)), pingMaterial);
  ping.rotation.x = -Math.PI / 2;
  ping.position.set(helipad.x, 0.007, helipad.z);

  // Fanion sur le toit : il bat doucement, face à l'observateur.
  const staff = kit.mesh(parent, kit.own(new CylinderGeometry(0.013, 0.013, flag.top - flag.base, 8)), kit.matte(TONE.soft), "cast");
  staff.position.set(flag.x, (flag.top + flag.base) / 2, flag.z);
  const pennant = new Group();
  pennant.position.set(flag.x, flag.top, flag.z);
  parent.add(pennant);
  kit.mesh(pennant, kit.own(triangles([0, 0, 0, 0, -flag.hoist, 0, flag.fly, -flag.hoist / 2, 0])), kit.matte(TONE.section, { glow: 0.45, side: DoubleSide }), "cast");

  return {
    update(t, energy) {
      pennant.rotation.y = VIEW.azimuth + Math.sin(t * 1.3) * 0.28 + Math.sin(t * 2.9) * 0.08 * (1 + energy);
      const phase = (t * 0.32) % 1;
      const reach = helipad.radius - helipad.width;
      ping.scale.setScalar(reach * (0.3 + 0.7 * phase));
      pingMaterial.opacity = 0.7 * (1 - phase) ** 1.6;
    },
  };
}
