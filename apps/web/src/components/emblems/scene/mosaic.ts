// Opérations — la mosaïque des incidents : neuf tuiles, trois qui se lèvent,
// et le repère au-dessus de la plus chaude, d'où part une onde.

import { CylinderGeometry, Group, type MeshBasicMaterial, type MeshLambertMaterial, RingGeometry, SphereGeometry } from "three";
import { MOSAIC, type TileTone, VIEW } from "../model";
import { type Kit, type Model, TONE } from "./kit";

export function buildMosaic(kit: Kit, parent: Group): Model {
  const { pitch, tile, tiles, hot, pin, pulse } = MOSAIC;
  const hotMaterial = kit.matte(TONE.alert, { glow: 0.25 });
  const materials: Record<TileTone, MeshLambertMaterial> = {
    plain: kit.matte(TONE.hi),
    soft: kit.matte(TONE.soft),
    section: kit.matte(TONE.section, { glow: 0.25 }),
    sectionSoft: kit.matte(TONE.sectionSoft, { glow: 0.1 }),
    alert: hotMaterial,
  };

  tiles.forEach((row, j) =>
    row.forEach((t, i) => {
      const x = (i - 1) * pitch;
      const z = (j - 1) * pitch;
      kit.box(parent, { x0: x - tile / 2, x1: x + tile / 2, y0: 0, y1: t.h, z0: z - tile / 2, z1: z + tile / 2 }, materials[t.tone]);
    }),
  );

  const hx = (hot.i - 1) * pitch;
  const hz = (hot.j - 1) * pitch;
  const hotTop = tiles[hot.j][hot.i].h;

  // Ondes : deux anneaux décalés d'une demi-période, à fleur de la tuile chaude.
  const waves = [0, 0.5].map((offset) => {
    const material: MeshBasicMaterial = kit.plain(TONE.alert, { opacity: 0.5 });
    const mesh = kit.mesh(parent, kit.own(new RingGeometry(1 - pulse.width / pulse.to, 1, 64)), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(hx, hotTop + 0.008, hz);
    mesh.renderOrder = 2;
    return { offset, mesh, material };
  });

  // Repère : une goutte (sphère + cône tangent), pointe en bas, et sa pastille
  // claire tournée vers l'observateur.
  const marker = new Group();
  marker.position.set(hx, hotTop + pin.gap, hz);
  parent.add(marker);
  const skin = kit.matte(TONE.section, { glow: 0.35 });
  const head = kit.mesh(marker, kit.own(new SphereGeometry(pin.head, 32, 20)), skin);
  head.position.y = pin.rise;
  const k = pin.head / pin.rise;
  const tangentY = pin.rise - pin.head * k;
  const cone = kit.mesh(marker, kit.own(new CylinderGeometry(pin.head * Math.sqrt(1 - k * k), 0, tangentY, 32, 1, true)), skin);
  cone.position.y = tangentY / 2;
  const facing = new Group();
  facing.position.y = pin.rise;
  facing.rotation.x = -VIEW.elevation;
  marker.add(facing);
  // Une calotte, pas un disque : un disque plan passerait sous la sphère en son centre.
  const cap = kit.own(new SphereGeometry(pin.head + 0.004, 28, 6, 0, Math.PI * 2, 0, Math.asin(pin.dot / pin.head)));
  kit.mesh(facing, cap, kit.plain(TONE.hi)).rotation.x = Math.PI / 2;

  return {
    update(t, energy) {
      marker.position.y = hotTop + pin.gap + Math.sin(t * 1.5) * 0.03;
      marker.rotation.y = VIEW.azimuth + Math.sin(t * 0.8) * (0.3 + 0.2 * energy);
      hotMaterial.emissiveIntensity = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(t * 2.2));
      for (const wave of waves) {
        const phase = (t * 0.4 + wave.offset) % 1;
        const eased = 1 - (1 - phase) ** 2;
        wave.mesh.scale.setScalar(pulse.from + (pulse.to - pulse.from) * eased);
        wave.material.opacity = 0.85 * (1 - phase) ** 1.5;
      }
    },
  };
}
