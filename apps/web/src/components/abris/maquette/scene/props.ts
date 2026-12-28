// Les objets du site : cabines, réservoirs, bornes, tentes de service, mâts,
// drapeau, véhicules, clôture, arbres, silhouettes, lits. Petits, simples,
// reconnaissables de loin — comme les accessoires d'une maquette.

import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Matrix4, SRGBColorSpace } from "three";
import type { ServiceUnit, SitePlan } from "@/lib/maquette";
import { Batch, frameOf } from "./batch";
import { MATTER } from "./palette";
import { tentCanvas, tentFrame } from "./tents";

const I = new Matrix4();

/** Une rangée de cabines ; celles qu'aucun hébergé ne demande encore restent pâles. */
export function toilets(b: Batch, u: ServiceUnit): void {
  b.frame = frameOf(u);
  const step = 1.25;
  const now = u.now ?? u.count;
  b.box(-u.w / 2, u.w / 2, 0, 0.12, -u.d / 2, u.d / 2, MATTER.slab);
  for (let i = 0; i < u.count; i++) {
    const x = -u.w / 2 + 0.25 + step * (i + 0.5);
    const needed = i < now;
    const body = needed ? MATTER.cabin : MATTER.cabinLater;
    b.box(x - 0.55, x + 0.55, 0.12, 2.25, -1.15, 0.25, body, { ground: 0 });
    b.box(x - 0.62, x + 0.62, 2.25, 2.36, -1.25, 0.4, needed ? MATTER.cabinRoof : MATTER.slab);
    b.box(x - 0.36, x + 0.36, 0.16, 2.02, 0.25, 0.3, needed ? MATTER.cabinDoor : MATTER.metal);
    b.tube(x + 0.38, 2.3, -1.0, 0.05, 0.7, MATTER.metal, 5);
  }
  // Un point de lavage des mains au bout de la rangée.
  b.box(u.w / 2 - 0.5, u.w / 2 - 0.1, 0.12, 0.95, 0.55, 1.0, MATTER.metal);
}

export function water(b: Batch, u: ServiceUnit): void {
  b.frame = frameOf(u);
  if (u.tankM3 === undefined) {
    // Une borne : un poteau, un bec, une dalle.
    b.box(-0.55, 0.55, 0, 0.08, -0.55, 0.55, MATTER.slab);
    b.tube(0, 0.08, 0, 0.09, 1.0, MATTER.tank, 8);
    b.box(-0.05, 0.05, 0.86, 0.95, 0, 0.38, MATTER.metal);
    b.tube(0, 1.08, 0, 0.13, 0.08, MATTER.dark, 8);
    return;
  }
  const r = u.w / 2;
  if (u.tankM3 <= 5) {
    // Citerne de 5 m³ sur son socle.
    b.box(-r, r, 0, 0.35, -r, r, MATTER.slab, { ground: 0, reach: 0.4 });
    b.tube(0, 0.35, 0, r * 0.88, 1.9, MATTER.tank, 20, 1, { ground: 0 });
    b.tube(0, 2.25, 0, r * 0.88, 0.32, MATTER.tankSoft, 20, 0.35);
    b.tube(0, 2.5, 0, 0.22, 0.12, MATTER.dark, 10);
    for (const y of [0.8, 1.4]) b.tube(0, y, 0, r * 0.9, 0.05, MATTER.cabinRoof, 20);
  } else {
    // Réservoir de tôle ondulée, bâche tendue.
    b.tube(0, 0, 0, r * 0.95, 1.6, MATTER.metal, 28, 1, { ground: 0 });
    for (const y of [0.3, 0.75, 1.2]) b.tube(0, y, 0, r * 0.965, 0.07, MATTER.cladding, 28);
    b.tube(0, 1.6, 0, r * 0.95, 0.5, MATTER.tankSoft, 28, 0.1);
  }
}

/** Une tente de service, aux cotes du bloc. */
function serviceTent(b: Batch, cloth: Batch, u: ServiceUnit, sign: Color): void {
  const t = { form: "marquee" as const, w: u.d, d: u.w, wall: 2.2, ridge: 3.5, areaM2: u.w * u.d };
  // La tente est couchée : son long côté fait la façade, vers le sud.
  const turn = new Matrix4().makeRotationY(Math.PI / 2);
  const frame = frameOf(u);
  b.frame = frame;
  cloth.frame = frame;
  const canvas = tentCanvas(t);
  const cc = canvas.getAttribute("color");
  // Les couleurs de la toile sont déjà dans les sommets : on les recopie telles quelles.
  cloth.add(canvas, turn, new Color(1, 1, 1));
  cloth.tint(cc.array as Float32Array);
  const poles = tentFrame(t);
  b.add(poles, turn, new Color(1, 1, 1));
  b.tint(poles.getAttribute("color").array as Float32Array);
  // Enseigne de couleur au-dessus de la façade.
  b.box(-1.5, 1.5, 2.35, 2.95, u.d / 2 + 0.42, u.d / 2 + 0.5, sign);
}

export function service(b: Batch, cloth: Batch, u: ServiceUnit, section: Color): void {
  switch (u.kind) {
    case "toilets":
      return toilets(b, u);
    case "water":
      return water(b, u);
    case "reception": {
      serviceTent(b, cloth, u, section);
      b.frame = frameOf(u);
      b.box(-1.4, 1.4, 0, 0.85, u.d / 2 + 0.7, u.d / 2 + 1.2, MATTER.crate, { ground: 0, reach: 0.8 });
      return;
    }
    case "medical": {
      serviceTent(b, cloth, u, MATTER.aid);
      b.frame = frameOf(u);
      // La croix blanche sur fond vert : le signal de premiers secours (ISO 7010).
      for (const [w, h] of [
        [0.42, 0.14],
        [0.14, 0.42],
      ])
        b.box(-w / 2, w / 2, 2.65 - h / 2, 2.65 + h / 2, u.d / 2 + 0.5, u.d / 2 + 0.54, MATTER.white);
      // La même croix, à plat sur le toit : on la voit d'en haut.
      return;
    }
    case "kitchen": {
      serviceTent(b, cloth, u, MATTER.canvasEdge);
      b.frame = frameOf(u);
      for (let i = 0; i < 3; i++) {
        const x = -3.4 + i * 3.4;
        b.box(x - 1.1, x + 1.1, 0.7, 0.8, u.d / 2 + 0.9, u.d / 2 + 1.6, MATTER.crate);
        for (const s of [-1, 1]) b.box(x + s * 0.95 - 0.04, x + s * 0.95 + 0.04, 0, 0.7, u.d / 2 + 1.2, u.d / 2 + 1.3, MATTER.pole);
        b.tube(x, 0.8, u.d / 2 + 1.25, 0.24, 0.35, MATTER.metal, 10);
      }
      return;
    }
    case "store": {
      // Les palettes sont le stock déclaré : douze, cinq ou une.
      b.frame = frameOf(u);
      b.box(-u.w / 2, u.w / 2, 0, 0.08, -u.d / 2, u.d / 2, MATTER.slab);
      for (let i = 0; i < 12; i++) {
        const x = -u.w / 2 + 1.1 + (i % 4) * 2.25;
        const z = -u.d / 2 + 1.1 + Math.floor(i / 4) * 1.9;
        b.box(x - 0.6, x + 0.6, 0.08, 0.2, z - 0.5, z + 0.5, MATTER.trunk);
        if (i >= u.count) continue;
        const h = 0.9 + ((i * 37) % 5) * 0.14;
        b.box(x - 0.55, x + 0.55, 0.2, 0.2 + h, z - 0.46, z + 0.46, i % 3 === 0 ? MATTER.cladding : MATTER.crate, { ground: 0, reach: 1 });
        b.box(x - 0.57, x + 0.57, 0.2 + h * 0.45, 0.2 + h * 0.52, z - 0.48, z + 0.48, MATTER.trunk);
      }
      return;
    }
    case "children": {
      b.frame = frameOf(u);
      b.box(-u.w / 2, u.w / 2, 0, 0.05, -u.d / 2, u.d / 2, MATTER.path);
      const [red, gold, blue, green] = MATTER.play;
      // Portique, toboggan, bac, ronde de tabourets.
      for (const s of [-1, 1]) {
        b.bar([-3.6 + s * 1.7, 0, -2.6], [-3.6 + s * 1.7, 2.4, -1.9], 0.07, red);
        b.bar([-3.6 + s * 1.7, 0, -1.2], [-3.6 + s * 1.7, 2.4, -1.9], 0.07, red);
      }
      b.bar([-5.3, 2.4, -1.9], [-1.9, 2.4, -1.9], 0.07, red);
      for (const x of [-4.4, -2.8]) {
        b.bar([x - 0.25, 2.4, -1.9], [x - 0.25, 0.6, -1.7], 0.02, MATTER.rope, 3);
        b.bar([x + 0.25, 2.4, -1.9], [x + 0.25, 0.6, -1.7], 0.02, MATTER.rope, 3);
        b.box(x - 0.3, x + 0.3, 0.55, 0.61, -1.85, -1.55, gold);
      }
      b.box(1.6, 2.9, 1.35, 1.45, -2.9, -1.7, blue);
      for (const x of [1.7, 2.8]) for (const z of [-2.8, -1.8]) b.box(x - 0.05, x + 0.05, 0, 2.2, z - 0.05, z + 0.05, blue);
      b.slab(2.25, 0.72, -0.55, 0.9, 0.07, 2.6, gold, [0.56, 0, 0]);
      b.tube(2.8, 0.05, 2.4, 1.5, 0.22, MATTER.crate, 24);
      b.tube(2.8, 0.2, 2.4, 1.35, 0.1, MATTER.canvasFamily, 24);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        b.tube(-3.4 + Math.cos(a) * 1.5, 0.05, 2 + Math.sin(a) * 1.5, 0.22, 0.34, [red, gold, blue, green][i % 4], 10);
      }
      return;
    }
    case "parking": {
      b.frame = frameOf(u);
      b.box(-u.w / 2, u.w / 2, 0, 0.04, -u.d / 2, u.d / 2, MATTER.road);
      for (let i = 0; i <= u.count; i++) {
        const x = -u.w / 2 + 0.3 + i * 3.4;
        b.box(x - 0.06, x + 0.06, 0.04, 0.055, -u.d / 2 + 0.5, u.d / 2 - 0.8, MATTER.line);
      }
      for (let i = 0; i < u.count; i++) vehicle(b, -u.w / 2 + 0.3 + (i + 0.5) * 3.4, -0.2, i);
      return;
    }
  }
}

function vehicle(b: Batch, x: number, z: number, i: number): void {
  const body = [MATTER.white, MATTER.canvasCollective, MATTER.cladding][i % 3];
  b.box(x - 0.95, x + 0.95, 0.45, 2.3, z - 2.6, z + 0.9, body, { ground: 0, reach: 1.2 });
  b.box(x - 0.95, x + 0.95, 0.45, 1.25, z + 0.9, z + 2.5, body, { ground: 0, reach: 1.2 });
  b.slab(x, 1.62, z + 1.25, 1.8, 0.08, 1.05, MATTER.glass, [0.95, 0, 0]);
  b.box(x - 0.93, x + 0.93, 1.25, 1.95, z + 0.85, z + 1.0, MATTER.dark);
  b.box(x - 0.97, x + 0.97, 1.35, 1.95, z - 0.1, z + 0.75, MATTER.glass);
  for (const dz of [-1.7, 1.6])
    for (const s of [-1, 1]) {
      const wheel = new Matrix4().makeRotationZ(Math.PI / 2).multiply(new Matrix4().makeScale(0.8, 0.24, 0.8));
      wheel.setPosition(x + s * 0.88, 0.4, z + dz);
      b.wheel(wheel, MATTER.dark);
    }
  b.box(x - 0.8, x + 0.8, 0.55, 0.72, z + 2.48, z + 2.54, MATTER.glass);
}

/** La clôture : poteaux, deux fils, et un portail ouvert au sud. */
export function fence(b: Batch, plan: SitePlan, section: Color): void {
  b.frame = I.clone();
  const [w, d] = [plan.site.w / 2, plan.site.d / 2];
  const gate = 4.2;
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) b.tube(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.055, 1.7, MATTER.pole, 5);
    for (const y of [0.35, 0.95, 1.6]) b.bar([x0, y, z0], [x1, y, z1], 0.02, MATTER.metal, 3);
  };
  run(-w, -d, w, -d);
  run(-w, -d, -w, d);
  run(w, -d, w, d);
  run(-w, d, plan.gateX - gate, d);
  run(plan.gateX + gate, d, w, d);
  for (const s of [-1, 1]) {
    const x = plan.gateX + s * gate;
    b.box(x - 0.28, x + 0.28, 0, 2.7, d - 0.28, d + 0.28, MATTER.lime, { ground: 0 });
    b.box(x - 0.34, x + 0.34, 2.7, 2.88, d - 0.34, d + 0.34, section);
    // Vantail ouvert vers l'intérieur.
    for (const y of [0.3, 1.0, 1.7]) b.bar([x, y, d - 0.3], [x - s * 0.5, y, d - 3.7], 0.035, MATTER.pole);
    for (let i = 0; i <= 6; i++) b.bar([x - (s * 0.5 * i) / 6, 0.2, d - 0.3 - (3.4 * i) / 6], [x - (s * 0.5 * i) / 6, 1.8, d - 0.3 - (3.4 * i) / 6], 0.022, MATTER.pole);
  }
}

export function mast(b: Batch, lamp: Batch, x: number, z: number): void {
  b.frame = new Matrix4().makeTranslation(x, 0, z);
  lamp.frame = b.frame;
  b.tube(0, 0, 0, 0.3, 0.3, MATTER.slab, 8);
  b.tube(0, 0.3, 0, 0.075, 6.2, MATTER.pole, 6, 0.7);
  b.box(-0.75, 0.75, 6.35, 6.45, -0.05, 0.05, MATTER.pole);
  for (const s of [-1, 1]) {
    b.box(s * 0.6 - 0.24, s * 0.6 + 0.24, 6.4, 6.62, -0.2, 0.2, MATTER.dark);
    lamp.box(s * 0.6 - 0.2, s * 0.6 + 0.2, 6.34, 6.4, -0.17, 0.17, MATTER.white);
  }
}

export function flagpole(b: Batch, x: number, z: number): void {
  b.frame = new Matrix4().makeTranslation(x, 0, z);
  b.tube(0, 0, 0, 0.5, 0.3, MATTER.slab, 12);
  b.tube(0, 0.3, 0, 0.07, 9.2, MATTER.metal, 8, 0.6);
  b.blob(0, 9.6, 0, 0.12, 0.12, 0.12, MATTER.play[1]);
}

/** Le drapeau : une nappe ondulée, à texturer. */
export function flagCloth(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const cols = 12;
  const at = (i: number, top: number): [number, number, number] => {
    const k = i / cols;
    return [k * 3, 7.55 + top * 1.9 - k * 0.12, Math.sin(k * 7) * 0.16 * k];
  };
  for (let i = 0; i < cols; i++) {
    const quad = [at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 0), at(i + 1, 1), at(i, 1)];
    const uvs = [
      [i / cols, 0],
      [(i + 1) / cols, 0],
      [(i + 1) / cols, 1],
      [i / cols, 0],
      [(i + 1) / cols, 1],
      [i / cols, 1],
    ];
    quad.forEach((p, k) => {
      pos.push(...p);
      uv.push(...uvs[k]);
    });
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (c) draw(c);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const css = (c: Color) => `#${c.getHexString()}`;

export const flagTexture = () =>
  texture(192, 128, (c) => {
    c.fillStyle = css(MATTER.flagRed);
    c.fillRect(0, 0, 192, 128);
    // Le pentagramme vert, cinq traits entrelacés.
    c.strokeStyle = css(MATTER.flagGreen);
    c.lineWidth = 6;
    c.lineJoin = "miter";
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const [x, y] = [96 + Math.cos(a) * 34, 66 + Math.sin(a) * 34];
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.stroke();
  });

/** Le panneau d'entrée : l'identifiant et le nom de l'abri, dans l'écriture où il a été saisi. */
export const signTexture = (plan: SitePlan, section: Color) =>
  texture(1024, 256, (c) => {
    c.fillStyle = css(MATTER.white);
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = css(section);
    c.fillRect(0, 0, 1024, 26);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = css(MATTER.dark);
    let size = 104;
    const font = () => (c.font = `600 ${size}px Inter, "Noto Naskh Arabic", Amiri, system-ui, sans-serif`);
    font();
    while (size > 34 && c.measureText(plan.name).width > 960) {
      size -= 4;
      font();
    }
    c.fillText(plan.name, 512, 126);
    c.font = "500 46px ui-monospace, Menlo, monospace";
    c.globalAlpha = 0.65;
    c.fillText(plan.code, 512, 216);
  });

/** Une ombre douce rectangulaire, pour poser les objets au sol. */
export const contactTexture = () =>
  texture(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.shadowColor = "#000";
    c.shadowBlur = 14;
    c.shadowOffsetX = 200;
    c.fillStyle = "#000";
    // On ne garde que l'ombre portée du rectangle, dessiné hors du cadre.
    for (let i = 0; i < 2; i++) c.fillRect(14 - 200, 14, 36, 36);
  });

/** La flaque de lumière d'un mât. */
export const poolTexture = () =>
  texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, "rgba(255,255,255,0.42)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

/** Une silhouette : le manteau et les épaules, blancs, teintés par instance ; la tête, à part, d'une seule teinte. */
export function figureGeometry(): { body: BufferGeometry; head: BufferGeometry } {
  const b = new Batch();
  const body = new Color(1, 1, 1);
  b.tube(0, 0, 0, 0.27, 1.05, body, 8, 0.72, { ground: 0, reach: 0.9 });
  b.blob(0, 1.12, 0, 0.27, 0.26, 0.19, body);
  const h = new Batch();
  h.tube(0, 1.28, 0, 0.09, 0.14, MATTER.head, 6);
  h.blob(0, 1.53, 0, 0.155, 0.18, 0.165, MATTER.head);
  return { body: b.build(), head: h.build() };
}

/** Un lit : matelas clair, oreiller, couverture blanche teintée par instance. Tête à −x. */
export function bedGeometry(): { base: BufferGeometry; cover: BufferGeometry } {
  const base = new Batch();
  base.box(-0.975, 0.975, 0.0, 0.2, -0.38, 0.38, MATTER.mattress, { ground: 0, reach: 0.25 });
  base.box(-0.92, -0.6, 0.2, 0.29, -0.28, 0.28, MATTER.white);
  const cover = new Batch();
  cover.box(-0.45, 0.985, 0.03, 0.25, -0.395, 0.395, new Color(1, 1, 1), { ground: 0, reach: 0.2 });
  cover.box(-0.5, -0.3, 0.2, 0.27, -0.39, 0.39, new Color(1, 1, 1));
  return { base: base.build(), cover: cover.build() };
}

export function roundTree(): BufferGeometry {
  const b = new Batch();
  b.tube(0, 0, 0, 0.2, 2, MATTER.trunk, 6, 0.6);
  b.blob(0, 3.1, 0, 1.6, 1.35, 1.55, MATTER.leaf, { ground: 1.6, reach: 2.6 });
  b.blob(0.8, 2.6, 0.45, 1.0, 0.85, 1.0, MATTER.leafDark, { ground: 1.6, reach: 2 });
  b.blob(-0.7, 3.4, -0.4, 0.95, 0.85, 0.9, MATTER.leaf, { ground: 1.6, reach: 2.6 });
  return b.build();
}

export function cypress(): BufferGeometry {
  const b = new Batch();
  b.tube(0, 0, 0, 0.16, 0.8, MATTER.trunk, 5);
  b.blob(0, 2.9, 0, 0.78, 2.5, 0.78, MATTER.leafDark, { ground: 0.4, reach: 4 });
  b.blob(0.12, 2.3, 0.1, 0.85, 1.7, 0.8, MATTER.leaf, { ground: 0.4, reach: 5 });
  return b.build();
}
