// Anticipation — un radar de veille : l'écran et ses cercles, le faisceau qui
// tourne, les plots qu'il rallume au passage, l'antenne qui le suit.

import {
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { RADAR } from "../model";
import { type Kit, type Model, TONE } from "./kit";

const TURN = Math.PI * 2;

/** Secteur du faisceau : vif sur le bord d'attaque (angle 0), éteint en queue. */
function sweepGeometry(radius: number, span: number): BufferGeometry {
  const steps = 30;
  const positions: number[] = [];
  const colors: number[] = [];
  const fade = (k: number) => Math.pow(k / steps, 1.5) * 0.85;
  for (let k = 0; k < steps; k++) {
    const a0 = -span + (k / steps) * span;
    const a1 = -span + ((k + 1) / steps) * span;
    positions.push(0, 0, 0, radius * Math.cos(a1), 0, radius * Math.sin(a1), radius * Math.cos(a0), 0, radius * Math.sin(a0));
    colors.push(1, 1, 1, (fade(k) + fade(k + 1)) / 2, 1, 1, 1, fade(k + 1), 1, 1, 1, fade(k));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  return geometry;
}

export function buildRadar(kit: Kit, parent: Group): Model {
  const { scope, rings, ringWidth, sweepSpan, sweepAt, blips, blipRadius, hub, mast, reflector } = RADAR;
  const top = scope.height;

  // Écran : un disque sombre, à peine teinté, sur lequel tout le reste se lit.
  const face = kit.mesh(parent, kit.own(new CylinderGeometry(scope.radius, scope.radius, scope.height, 72)), kit.matte(TONE.screen), "receive");
  face.position.y = top / 2;

  const trace = kit.plain(TONE.section, { opacity: 0.7 });
  for (const r of rings) {
    const ring = kit.mesh(parent, kit.own(new RingGeometry(r - ringWidth / 2, r + ringWidth / 2, 72)), trace);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = top + 0.003;
    ring.renderOrder = 1;
  }
  const axis = kit.plain(TONE.section, { opacity: 0.28 });
  const span = kit.own(new PlaneGeometry(rings[rings.length - 1] * 2, 0.018));
  for (const turn of [0, Math.PI / 2]) {
    const line = kit.mesh(parent, span, axis);
    line.rotation.set(-Math.PI / 2, 0, turn);
    line.position.y = top + 0.002;
  }

  // Faisceau : un groupe qui tourne autour de la verticale, bord d'attaque sur +x.
  const sweep = new Group();
  sweep.position.y = top + 0.005;
  parent.add(sweep);
  const range = rings[rings.length - 1] + ringWidth / 2;
  const wedge = kit.mesh(sweep, kit.own(sweepGeometry(range, sweepSpan)), kit.plain(TONE.section, { vertexAlpha: true, side: DoubleSide }));
  wedge.renderOrder = 2;
  const edge = kit.mesh(sweep, kit.own(new PlaneGeometry(range, 0.034)), kit.plain(TONE.section, { opacity: 0.95 }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(range / 2, 0.001, 0);
  edge.renderOrder = 3;

  // Plots : chacun sa matière, son éclat dépend du temps écoulé depuis le passage du faisceau.
  const dot = kit.own(new CircleGeometry(blipRadius, 24));
  const echoes = blips.map((b) => {
    const material: MeshBasicMaterial = kit.plain(b.warn ? TONE.warn : TONE.section, { opacity: 0.5 });
    const mesh = kit.mesh(parent, dot, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(b.r * Math.cos(b.a), top + 0.008, b.r * Math.sin(b.a));
    mesh.renderOrder = 4;
    return { angle: b.a, mesh, material };
  });

  // Antenne : moyeu, mât, réflecteur cerclé et son cornet. Elle tourne avec le faisceau.
  const base = kit.mesh(parent, kit.own(new CylinderGeometry(hub.radius, hub.radius * 1.12, hub.height, 32)), kit.matte(TONE.hi), "both");
  base.position.y = top + hub.height / 2;
  const pole = kit.mesh(parent, kit.own(new CylinderGeometry(mast.radius, mast.radius, mast.top - top, 16)), kit.matte(TONE.soft), "cast");
  pole.position.y = (mast.top + top) / 2;

  // Dans ce groupe, +x est la direction du faisceau ; le creux du réflecteur lui fait face.
  const antenna = new Group();
  parent.add(antenna);
  const { curve, span: opening, y0, y1, frame, ribs, feed } = reflector;
  const mid = (y0 + y1) / 2;
  const panel = kit.mesh(antenna, kit.own(new CylinderGeometry(curve, curve, y1 - y0, 24, 1, true, -Math.PI / 2 - opening / 2, opening)), kit.matte(TONE.hi, { side: DoubleSide }), "cast");
  panel.position.set(curve, mid, 0);
  const trim = kit.matte(TONE.section, { glow: 0.5 });
  const arc = kit.own(new TorusGeometry(curve, frame, 6, 28, opening));
  for (const y of [y0, y1]) {
    const rail = kit.mesh(antenna, arc, trim);
    rail.rotation.set(-Math.PI / 2, 0, Math.PI - opening / 2);
    rail.position.set(curve, y, 0);
  }
  // Montants des deux bords, puis nervures plus fines sur la face creuse.
  const post = kit.own(new CylinderGeometry(frame, frame, y1 - y0, 8));
  const rib = kit.own(new CylinderGeometry(frame * 0.6, frame * 0.6, y1 - y0, 6));
  for (const [part, geometry] of [[-0.5, post], [0.5, post], ...ribs.map((r) => [r, rib] as const)] as const) {
    const phi = part * opening;
    kit.mesh(antenna, geometry, trim).position.set(curve * (1 - Math.cos(phi)), mid, curve * Math.sin(phi));
  }
  const reach = Math.hypot(feed.reach, feed.rise);
  const arm = kit.mesh(antenna, kit.own(new CylinderGeometry(0.014, 0.014, reach, 8)), kit.matte(TONE.low));
  arm.rotation.z = -Math.atan2(feed.reach, feed.rise);
  arm.position.set(feed.reach / 2, y0 + feed.rise / 2, 0);
  kit.mesh(antenna, kit.own(new SphereGeometry(feed.radius, 16, 12)), trim).position.set(feed.reach, y0 + feed.rise, 0);

  return {
    update(t) {
      const angle = sweepAt + t * 1.1;
      sweep.rotation.y = -angle;
      antenna.rotation.y = -angle;
      for (const echo of echoes) {
        const since = (((angle - echo.angle) % TURN) + TURN) % TURN;
        const glow = Math.exp(-since * 0.85);
        echo.material.opacity = 0.2 + 0.8 * glow;
        echo.mesh.scale.setScalar(1 + 0.5 * glow);
      }
    },
  };
}
