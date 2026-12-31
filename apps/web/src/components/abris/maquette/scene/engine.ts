// ============================================================================
// IRIS — la scène d'une maquette d'abri (three.js, chargé à la demande)
//
// La scène reçoit un plan de site et le DESSINE ; elle ne calcule rien qui
// soit une donnée. Elle ne tourne pas en boucle : une image n'est produite que
// si quelque chose a changé (caméra, lecture, heure, plan). Sans carte
// graphique, elle se rend quand même, en plus petit pendant le mouvement.
// ============================================================================

import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { atHour, boundsOf, DEFAULT_LL, placeBeds, sunPosition, toSite, type PersonKind, type Place, type Rect, type SitePlan } from "@/lib/maquette";
import { Batch } from "./batch";
import { buildings, floorOf, ghostShell, heightOf, LEVEL_H, pitch } from "./buildings";
import { direction, frameSite } from "./framing";
import { paths, terrain, type Terrain } from "./ground";
import { BOTH, matter, Shared, type Uniform } from "./materials";
import { CLAY, LIGHT, MATTER, readPalette, SKY, type ReadPalette } from "./palette";
import { bedGeometry, contactTexture, cypress, fence, figureGeometry, flagCloth, flagpole, flagTexture, mast, poolTexture, roundTree, service, signTexture } from "./props";
import { tentCanvas, tentFrame } from "./tents";

export type Reading = "model" | "occupancy" | "services";
export type Shot = "overview" | "plan" | "ground";

export interface SceneView {
  reading: Reading;
  /** Niveau de coupe : `null` toits fermés ; sinon le dernier niveau visible (0 : rez-de-chaussée). */
  cut: number | null;
  /** Heure du jour, au Maroc. */
  hour: number;
  people: boolean;
}

/** Un point à étiqueter, dans le repère du site. */
export interface Anchor {
  id: string;
  x: number;
  y: number;
  z: number;
}
export interface Projected {
  id: string;
  x: number;
  y: number;
  /** Devant la caméra et dans le cadre. */
  shown: boolean;
}

export interface SceneMount {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  /** Le cadre : donne la taille, le fond et les couleurs de la section. */
  root: HTMLElement;
  plan: SitePlan;
  view: SceneView;
  ll: readonly [number, number] | null;
  day: Date;
  /** « Mouvement réduit » : pas d'apparition, pas de travelling. */
  calm: boolean;
  onShow: () => void;
  onLost: () => void;
  onPick: (code: string | null) => void;
  onHover: (code: string | null) => void;
  onFrame: (points: Projected[], heading: number) => void;
}

export interface SceneHandle {
  setPlan: (plan: SitePlan) => void;
  setView: (view: SceneView) => void;
  setAnchors: (anchors: Anchor[]) => void;
  select: (code: string | null, fly: boolean) => void;
  shot: (shot: Shot) => void;
  flyTo: (x: number, z: number, span: number) => void;
  orbit: (yaw: number, pitch: number) => void;
  zoom: (factor: number) => void;
  spin: (on: boolean) => void;
  /** La molette zoome (maquette active ou plein écran) ou laisse défiler la page. */
  wheel: (on: boolean) => void;
  touch: (free: boolean) => void;
  snapshot: () => string;
  dispose: () => void;
}

const FOV = 30;
const RAD = Math.PI / 180;
const UP = new Vector3(0, 1, 0);

function isSoftware(gl: WebGL2RenderingContext): boolean {
  let name = String(gl.getParameter(gl.RENDERER) ?? "");
  if (/^(webkit webgl|mozilla)$/i.test(name.trim())) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "");
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

const mixHex = (a: string, b: string, t: number) => `#${new Color(a).lerp(new Color(b), t).getHexString()}`;
const step = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Le rectangle qui entoure plusieurs objets posés au sol. */
const around = (units: readonly Rect[]): Rect => {
  const b = boundsOf(units);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0 };
};

/** Tout ce qui dépend du plan : reconstruit quand la fiche change. */
interface Model {
  group: Group;
  terrain: Terrain;
  apply: (view: SceneView, palette: ReadPalette, night: number) => void;
  setSelected: (p: Place | null, palette: ReadPalette) => void;
  pick: InstancedMesh;
  dispose: () => void;
}

function buildModel(plan: SitePlan, shared: Shared, palette: ReadPalette, u: { clayWorld: Uniform<number>; clayService: Uniform<number>; clayCanvas: Uniform<number>; open: Uniform<number> }): Model {
  const group = new Group();
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(t: T): T => (owned.push(t), t);
  const add = (geometry: BufferGeometry, material: Material, cast = true, receive = true, parent: Group = group) => {
    const mesh = new Mesh(own(geometry), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const instances = (geometry: BufferGeometry, material: Material, matrices: Matrix4[], cast = true, receive = true, parent: Group = group) => {
    const mesh = new InstancedMesh(geometry, material, Math.max(1, matrices.length));
    mesh.count = matrices.length;
    matrices.forEach((mt, i) => mesh.setMatrixAt(i, mt));
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = false;
    own(mesh);
    parent.add(mesh);
    return mesh;
  };
  const ghost = plan.form === "unknown";
  /** Un site hybride a les deux : des tentes, et des bâtiments. */
  const tents = plan.places.filter((p) => p.kind === "tent");
  const built = plan.wings.length > 0 || plan.halls.length > 0;

  // --- matières ---
  const world = own(matter(shared, { clay: u.clayWorld }));
  const props = own(matter(shared, { clay: u.clayService }));
  const lampGlow = own(matter(shared, { clay: u.clayWorld, glow: 2.6 }));
  const window_ = own(matter(shared, { clay: u.clayWorld, glow: 1.15 }));
  const roofing = own(matter(shared, { clay: u.clayWorld, open: u.open, side: BOTH }));
  const roofGlass = own(matter(shared, { clay: u.clayWorld, open: u.open, glow: 0.9, side: BOTH }));
  roofing.userData.roof = roofGlass.userData.roof = true;
  const xray = own(matter(shared, { clay: u.clayWorld, opacity: 0.13 }));
  const xrayRoof = own(matter(shared, { clay: u.clayWorld, opacity: 0.07, side: BOTH }));

  // --- terrain, chemins ---
  const land = terrain(plan);
  add(land.geometry, world, false);
  const flats = new Batch();
  paths(flats, plan, land);
  if (plan.pitch) pitch(flats, plan);
  add(flats.build(), world, !!plan.pitch);

  // --- ombres de contact : tout ce qui touche le sol ---
  const contactMap = own(contactTexture());
  const contact = own(new MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false, opacity: 0.38, color: 0x000000 }));
  const plane = own(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const solids = [...tents, ...plan.wings, ...plan.halls, ...plan.services.filter((s) => s.kind !== "parking" && s.kind !== "children")];
  const pose = new Matrix4();
  const quat = new Quaternion();
  const at = (x: number, y: number, z: number, rot: number, sx = 1, sy = 1, sz = 1) => pose.compose(new Vector3(x, y, z), quat.setFromAxisAngle(UP, rot), new Vector3(sx, sy, sz)).clone();
  const shadows = instances(plane, contact, solids.map((s) => at(s.x, 0.11, s.z, s.rot ?? 0, (s.w + 0.5) * 1.72, 1, (s.d + 0.5) * 1.72)), false, false);
  shadows.renderOrder = 1;
  // L'ombre du socle sur la table.
  const table = instances(plane, contact, [at(0, -land.depth - 0.4, 0, 0, land.half.x * 3.7, 1, land.half.z * 3.7)], false, false);
  table.renderOrder = -1;

  // --- services, clôture, mâts, drapeau, panneau ---
  const props_ = new Batch();
  const cloth = new Batch();
  for (const s of plan.services) service(props_, cloth, s, palette.section);
  const missing = new Batch();
  for (const kind of new Set(plan.services.map((s) => s.kind))) {
    if (!plan.missing[kind]) continue;
    const units = plan.services.filter((s) => s.kind === kind);
    // Un liseré au sol autour du service dont la fiche déclare le manque : un seul pour le point d'eau, un par bloc de latrines.
    for (const s of kind === "toilets" ? units : [around(units)]) {
      missing.frame = new Matrix4().makeRotationY(s.rot ?? 0).setPosition(s.x, 0, s.z);
      const [w, d, e] = [s.w / 2 + 0.9, s.d / 2 + 0.9, 0.32];
      missing.box(-w, w, 0.03, 0.12, -d, -d + e, palette.warn).box(-w, w, 0.03, 0.12, d - e, d, palette.warn);
      missing.box(-w, -w + e, 0.03, 0.12, -d + e, d - e, palette.warn).box(w - e, w, 0.03, 0.12, -d + e, d - e, palette.warn);
    }
  }
  const rings = matter(shared, {});
  own(rings);
  if (!missing.empty) add(missing.build(), rings, false, false);
  if (!props_.empty) add(props_.build(), props);
  const clothMatter = own(matter(shared, { clay: u.clayService, glow: 0.7, side: BOTH }));
  if (!cloth.empty) add(cloth.build(), clothMatter);

  const fixtures = new Batch();
  const lamps = new Batch();
  fence(fixtures, plan, palette.section);
  for (const p of plan.masts) mast(fixtures, lamps, p.x, p.z);
  const flagAt = { x: plan.gateX + 7.5, z: plan.site.d / 2 - 3 };
  flagpole(fixtures, flagAt.x, flagAt.z);
  fixtures.frame = new Matrix4();
  const signX = plan.gateX - 10.2;
  const signZ = plan.site.d / 2 + 0.5;
  for (const s of [-1, 1]) fixtures.box(signX + s * 3.4 - 0.08, signX + s * 3.4 + 0.08, 0, 3.0, signZ - 0.08, signZ + 0.08, MATTER.pole);
  fixtures.box(signX - 3.75, signX + 3.75, 1.05, 3.0, signZ - 0.12, signZ - 0.02, MATTER.dark);
  add(fixtures.build(), world);
  // Un éclairage déclaré manquant reste éteint : la vue de nuit le montre.
  const dark = !!plan.missing.lighting;
  if (!lamps.empty) add(lamps.build(), dark ? world : lampGlow, false);

  const textured = (geometry: BufferGeometry, map: Texture, side = BOTH) => {
    const m = own(matter(shared, { vertexColors: false, side }));
    m.map = own(map);
    return add(geometry, m, true);
  };
  const flag = textured(flagCloth(), flagTexture());
  flag.position.set(flagAt.x, 0, flagAt.z);
  const sign = textured(new PlaneGeometry(7.3, 1.82), signTexture(plan, palette.section));
  sign.position.set(signX, 2.02, signZ + 0.01);
  sign.castShadow = false;

  // Les flaques de lumière des mâts, la nuit.
  const poolMap = own(poolTexture());
  const pool = own(new MeshBasicMaterial({ map: poolMap, transparent: true, depthWrite: false, blending: AdditiveBlending, color: LIGHT.lamp.clone(), opacity: 0 }));
  const pools = instances(plane, pool, dark ? [] : plan.masts.map((p) => at(p.x, 0.16, p.z, 0, 27, 1, 27)), false, false);
  pools.renderOrder = 2;

  // --- arbres ---
  const trees = [false, true].map((tall) => plan.trees.filter((t) => t.tall === tall).map((t) => at(t.x, land.heightAt(t.x, t.z) - 0.1, t.z, t.size * 9, t.size, t.size * (0.9 + (t.size % 0.2)), t.size)));
  instances(own(roundTree()), world, trees[0]);
  instances(own(cypress()), world, trees[1]);

  // --- tentes ---
  const tints: { mesh: InstancedMesh; paint: (view: SceneView, p: ReadPalette) => void }[] = [];
  const occupancyColor = (used: number, beds: number, p: ReadPalette) => {
    const free = CLAY[p.dark ? "dark" : "light"].clone();
    return used <= 0 ? free : free.lerp(p.section, 0.35 + 0.65 * (used / Math.max(1, beds)));
  };
  plan.tentModels.forEach((model, rank) => {
    const mine = tents.filter((p) => (p.model ?? 0) === rank);
    if (mine.length === 0) return;
    const poses = mine.map((p) => at(p.x, 0, p.z, p.rot));
    instances(own(tentFrame(model)), world, poses);
    const toile = own(matter(shared, { clay: u.clayCanvas, open: u.open, glow: 1.15, lit: model.ridge, side: BOTH }));
    toile.userData.roof = true;
    const geometry = own(tentCanvas(model));
    // Une toile n'est éclairée la nuit que si la tente est habitée.
    geometry.setAttribute("aLit", new InstancedBufferAttribute(new Float32Array(mine.map((p) => (p.used > 0 && !dark ? 0.55 + 0.45 * (p.used / p.beds) : 0))), 1));
    const mesh = instances(geometry, toile, poses);
    tints.push({
      mesh,
      paint: (view, p) => {
        const c = new Color();
        mine.forEach((t, i) => {
          if (view.reading === "occupancy") c.copy(occupancyColor(t.used, t.beds, p));
          else c.setScalar(0.95 + ((i * 7919) % 13) / 170);
          mesh.setColorAt(i, c);
        });
      },
    });
  });

  // --- bâtiments, niveau par niveau ---
  const shells: { mesh: Mesh; solid: Material; ghosted: Material }[] = [];
  const levelGroups: Group[] = [];
  const roofGroup = new Group();
  if (built) {
    const { levels, roof } = buildings(plan);
    levels.forEach((l) => {
      const g = new Group();
      group.add(g);
      levelGroups.push(g);
      if (!l.shell.empty) shells.push({ mesh: add(l.shell.build(), world, true, true, g), solid: world, ghosted: xray });
      if (!l.glass.empty) shells.push({ mesh: add(l.glass.build(), window_, false, true, g), solid: window_, ghosted: xray });
      if (!l.inside.empty) shells.push({ mesh: add(l.inside.build(), world, true, true, g), solid: world, ghosted: xray });
    });
    group.add(roofGroup);
    if (!roof.shell.empty) shells.push({ mesh: add(roof.shell.build(), roofing, true, true, roofGroup), solid: roofing, ghosted: xrayRoof });
    if (!roof.glass.empty) shells.push({ mesh: add(roof.glass.build(), roofGlass, true, true, roofGroup), solid: roofGlass, ghosted: xrayRoof });
    if (ghost) {
      const { faces, edges } = ghostShell(plan);
      const veil = own(matter(shared, { opacity: palette.dark ? 0.12 : 0.3 }));
      add(faces.build(), veil, false, false).renderOrder = 3;
      add(edges.build(), world, false, false);
    }
  }

  // --- lits : ceux des tentes, puis ceux des salles, par niveau ---
  const beds = bedGeometry();
  own(beds.base);
  own(beds.cover);
  const bedLevels: { base: InstancedMesh; cover: InstancedMesh; level: number | "tents" }[] = [];
  const floors: (number | "tents")[] = [...(tents.length > 0 ? ["tents" as const] : []), ...(built ? Array.from({ length: plan.levels }, (_, lv) => lv) : [])];
  const on = (floor: number | "tents") => (floor === "tents" ? tents : plan.places.filter((p) => p.kind !== "tent" && p.level === floor));
  for (const lv of floors) {
    const bases: Matrix4[] = [];
    const covers: Matrix4[] = [];
    for (const p of on(lv)) {
      const y = floorOf(p) + 0.01;
      placeBeds(p).forEach((b, i) => {
        const s = toSite(p, b.x, b.z);
        const m = at(s.x, y, s.z, p.rot + b.turn, b.length / 1.95, 1, 1);
        bases.push(m);
        if (i < p.used) covers.push(m);
      });
    }
    const base = instances(beds.base, world, bases, false);
    const cover = instances(beds.cover, props, covers, false);
    bedLevels.push({ base, cover, level: lv });
    tints.push({
      mesh: cover,
      paint: (view, p) => {
        const c = new Color();
        for (let i = 0; i < covers.length; i++) {
          if (view.reading === "occupancy") c.copy(p.section);
          else c.copy(MATTER.blankets[(i * 31 + ((i * i) % 7)) % MATTER.blankets.length]);
          cover.setColorAt(i, c);
        }
      },
    });
  }

  // --- lecture Occupation d'un bâtiment : chaque salle est une jauge pleine de ses hébergés ---
  const cube = own(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  const gauges: { fill: InstancedMesh; frame: InstancedMesh; level: number }[] = [];
  if (built) {
    const fillMatter = own(matter(shared, { vertexColors: false }));
    const freeMatter = own(matter(shared, { vertexColors: false, opacity: 0.34 }));
    const full = (p: Place) => (p.kind === "bay" ? 2.6 : LEVEL_H - 0.55);
    const ground = (p: Place) => floorOf(p) + 0.05;
    for (let lv = 0; lv < plan.levels; lv++) {
      const cells = on(lv);
      const fill = instances(cube, fillMatter, cells.map((p) => at(p.x, ground(p), p.z, p.rot, p.w - 0.5, Math.max(0.02, (full(p) * p.used) / Math.max(1, p.beds)), p.d - 0.5)), true, true);
      // Ce qui reste libre : un volume clair posé SUR le plein, jamais au même endroit (deux faces confondues scintillent).
      const rest = cells.filter((p) => p.used < p.beds);
      const taken = (p: Place) => (full(p) * p.used) / Math.max(1, p.beds);
      const frame = instances(cube, freeMatter, rest.map((p) => at(p.x, ground(p) + taken(p) + 0.05, p.z, p.rot, p.w - 0.5, full(p) - taken(p) - 0.05, p.d - 0.5)), false, false);
      frame.renderOrder = 2;
      gauges.push({ fill, frame, level: lv });
      tints.push({ mesh: fill, paint: (_v, p) => cells.forEach((c, i) => fill.setColorAt(i, occupancyColor(c.used, c.beds, p))) });
      tints.push({ mesh: frame, paint: (_v, p) => rest.forEach((_c, i) => frame.setColorAt(i, CLAY[p.dark ? "dark" : "light"])) });
    }
  }

  // --- silhouettes ---
  const figure = figureGeometry();
  own(figure.body);
  own(figure.head);
  const people: { mesh: Group; where: "outside" | "tents" | number }[] = [];
  const peopleMatter = own(matter(shared, {}));
  const crowd = (where: "outside" | "tents" | number) => {
    const list = plan.figures.filter((f) => (where === "outside" ? !f.inside : f.inside && (where === "tents" ? f.tent : !f.tent && f.level === where)));
    const size: Record<PersonKind, number> = { children: 0.7, adults: 1, elderly: 0.96, unknown: 0.95, staff: 1.04 };
    const y = typeof where === "number" ? floorOf({ kind: "room", level: where }) + 0.02 : 0.05;
    const poses = list.map((f, i) => at(f.x, y, f.z, f.rot, size[f.kind] * 1.12, size[f.kind] * (1.08 + (i % 5) * 0.015), size[f.kind] * 1.12));
    const both = new Group();
    group.add(both);
    const mesh = instances(figure.body, peopleMatter, poses, true, true, both);
    instances(figure.head, peopleMatter, poses, true, true, both);
    people.push({ mesh: both, where });
    tints.push({ mesh, paint: (_v, p) => list.forEach((f, i) => mesh.setColorAt(i, p.ages[f.kind])) });
  };
  crowd("outside");
  floors.forEach(crowd);

  // --- désignation : une boîte par cellule, invisible, que l'on vise du pointeur ---
  const pick = new InstancedMesh(cube, own(new MeshBasicMaterial()), Math.max(1, plan.places.length));
  pick.count = plan.places.length;
  plan.places.forEach((p, i) => pick.setMatrixAt(i, at(p.x, floorOf(p), p.z, p.rot, p.w, heightOf(plan, p), p.d)));
  pick.visible = false;
  pick.computeBoundingSphere();
  own(pick);
  group.add(pick);

  const markMatter = own(new MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false }));
  const edgeMatter = own(new MeshBasicMaterial());
  const mark = new Group();
  const veil = new Mesh(cube, markMatter);
  veil.renderOrder = 4;
  mark.add(veil);
  const bars = Array.from({ length: 12 }, () => {
    const b = new Mesh(cube, edgeMatter);
    mark.add(b);
    return b;
  });
  mark.visible = false;
  group.add(mark);

  return {
    group,
    terrain: land,
    pick,
    apply(view, p, night) {
      const occupancy = view.reading === "occupancy";
      const cut = view.cut;
      const shown = (lv: number) => cut === null || lv <= cut;
      levelGroups.forEach((g, lv) => (g.visible = shown(lv)));
      // Lectures Occupation et Services : le bâti devient de verre, on voit les jauges au-dedans et les latrines derrière.
      const glass = view.reading !== "model";
      for (const s of shells) {
        s.mesh.material = glass ? s.ghosted : s.solid;
        s.mesh.castShadow = !glass && s.solid !== window_;
      }
      gauges.forEach((g) => (g.fill.visible = g.frame.visible = occupancy && shown(g.level)));
      // Les intérieurs ne se dessinent que si on peut les voir.
      const openTop = cut !== null;
      // Une salle en lecture Occupation est une jauge : ni lits ni silhouettes au-dedans.
      const inside = (floor: number | "tents") => (floor === "tents" ? openTop : !occupancy && (ghost || (openTop && shown(floor))));
      bedLevels.forEach((b) => (b.base.visible = b.cover.visible = inside(b.level)));
      people.forEach((c) => (c.mesh.visible = view.people && (c.where === "outside" || (inside(c.where) && (typeof c.where !== "number" || c.where === cut || ghost)))));
      for (const t of tints) {
        t.paint(view, p);
        if (t.mesh.instanceColor) t.mesh.instanceColor.needsUpdate = true;
      }
      pool.opacity = night * 0.5;
      pools.visible = night > 0.02;
      contact.opacity = 0.4 - night * 0.15;
    },
    setSelected(place, p) {
      mark.visible = !!place;
      if (!place) return;
      const [w, h, d] = [place.w + 0.35, heightOf(plan, place) + 0.15, place.d + 0.35];
      mark.position.set(place.x, floorOf(place) + 0.03, place.z);
      mark.rotation.y = place.rot;
      veil.scale.set(w, h, d);
      markMatter.color.copy(p.accent);
      edgeMatter.color.copy(p.accent);
      const e = Math.max(0.07, Math.min(0.14, w * 0.018));
      let i = 0;
      for (const y of [0, h - e]) {
        for (const s of [-1, 1]) {
          bars[i].position.set(0, y, (s * d) / 2);
          bars[i++].scale.set(w + e, e, e);
          bars[i].position.set((s * w) / 2, y, 0);
          bars[i++].scale.set(e, e, d + e);
        }
      }
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          bars[i].position.set((a * w) / 2, 0, (b * d) / 2);
          bars[i++].scale.set(e, h, e);
        }
    },
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}

export function mountShelterScene(o: SceneMount): SceneHandle {
  const { canvas, gl, root } = o;
  const software = isSoftware(gl);
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Les ombres d'une scène immobile ne se recalculent qu'au changement.
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 2000);
  const hemi = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(software ? 1536 : 3072);
  sun.shadow.radius = 2.2;
  sun.shadow.bias = -0.0002;
  // Une lumière d'appoint sans ombre, à l'opposé : les faces sombres gardent du modelé.
  const fill = new DirectionalLight();
  scene.add(hemi, sun, sun.target, fill);

  const shared = new Shared();
  const uniforms = { clayWorld: { value: 0 }, clayService: { value: 0 }, clayCanvas: { value: 0 }, open: { value: 0 } };
  let palette = readPalette(root);
  let plan = o.plan;
  let view = o.view;
  let model: Model = buildModel(plan, shared, palette, uniforms);
  scene.add(model.group);
  let selected: string | null = null;
  let anchors: Anchor[] = [];
  let night = 0;
  let height = 1;
  let disposed = false;
  let lost = false;
  let shownOnce = false;
  let spinning = false;
  let visible = true;

  // --- commandes ---
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !o.calm;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.8;
  controls.enableZoom = true;
  controls.autoRotateSpeed = 0.7;
  controls.maxPolarAngle = 86 * RAD;
  controls.minPolarAngle = 0.02;
  controls.screenSpacePanning = false;
  // Un doigt vertical fait défiler la page ; horizontal, il tourne la maquette.
  canvas.style.touchAction = "pan-y";
  let wheelOn = false;
  const gateWheel = (ev: WheelEvent) => {
    // Ctrl + molette (ou pincement du pavé tactile) zoome toujours ; la molette seule, une fois la maquette active.
    if (!wheelOn && !ev.ctrlKey) ev.stopImmediatePropagation();
  };
  canvas.addEventListener("wheel", gateWheel, { capture: true });

  // --- cadrage ---
  const reach = () => Math.hypot(model.terrain.half.x, model.terrain.half.z);
  const frameAt = (azimuth: number, elevation: number) =>
    frameSite({ x: model.terrain.half.x * 0.96, z: model.terrain.half.z * 0.96, height, depth: model.terrain.depth }, azimuth, elevation, FOV * RAD, camera.aspect);
  /** Un peu d'air entre le site et le bord du cadre. */
  const AIR = 1.05;

  interface Pose {
    target: Vector3;
    azimuth: number;
    elevation: number;
    distance: number;
    /** On regarde le site entier, à cette échelle (1 : il remplit le cadre). Absent : on regarde un point du site. */
    zoom?: number;
  }
  /** Le site entier tel que la caméra l'a cadré : il reste centré quand on tourne autour. */
  let whole: { zoom: number; target: Vector3; distance: number } | null = null;
  const poseNow = (): Pose => {
    const v = camera.position.clone().sub(controls.target);
    const distance = v.length();
    return { target: controls.target.clone(), azimuth: Math.atan2(v.x, v.z), elevation: Math.asin(v.y / distance), distance, zoom: whole?.zoom };
  };
  const setPose = (p: Pose) => {
    controls.target.copy(p.target);
    camera.position.copy(p.target).addScaledVector(direction(p.azimuth, p.elevation), p.distance);
    camera.lookAt(p.target);
    whole = p.zoom === undefined ? null : { zoom: p.zoom, target: p.target.clone(), distance: p.distance };
  };
  let flight: { from: Pose; to: Pose; start: number; ms: number } | null = null;
  const fly = (to: Pose, ms = 950) => {
    // Le chemin le plus court autour du site.
    const from = poseNow();
    while (to.azimuth - from.azimuth > Math.PI) to.azimuth -= 2 * Math.PI;
    while (to.azimuth - from.azimuth < -Math.PI) to.azimuth += 2 * Math.PI;
    if (o.calm || !shownOnce) {
      setPose(to);
      controls.update();
      invalidate();
      return;
    }
    flight = { from, to, start: 0, ms };
    invalidate();
  };
  const OVERVIEW = { azimuth: 30 * RAD, elevation: 33 * RAD };
  /** L'angle d'ouverture ; un cadre étroit (téléphone) se lit mieux de plus haut. */
  const opening = () => (camera.aspect < 1.15 ? { azimuth: 17 * RAD, elevation: 44 * RAD } : OVERVIEW);
  /**
   * Le site entier sous un angle. La distance de la vue d'ensemble sert de plancher : la maquette
   * ne s'approche ni ne recule quand on tourne, sauf si un angle demande plus de recul.
   */
  const poseWhole = (azimuth: number, elevation: number, zoom: number): Pose => {
    const { aim, distance } = frameAt(azimuth, elevation);
    const open = opening();
    const back = Math.max(distance, frameAt(open.azimuth, open.elevation).distance);
    return { target: aim.multiplyScalar(zoom), azimuth, elevation, distance: back * AIR * zoom, zoom };
  };
  const poseOf = (shot: Shot): Pose => {
    if (shot === "plan") {
      // De dessus, le site remplit le cadre, même si la vue d'ensemble demande plus de recul.
      const top = poseWhole(0, 89.2 * RAD, 1);
      return poseWhole(0, 89.2 * RAD, (frameAt(0, 89.2 * RAD).distance * AIR) / top.distance);
    }
    if (shot === "ground") {
      // À hauteur d'homme, au portail, le regard vers le cœur du site.
      const d = Math.min(46, plan.site.d * 0.42);
      return { target: new Vector3(plan.gateX * 0.7, 2.4, plan.site.d / 2 - d * 0.55), azimuth: 13 * RAD, elevation: 4.5 * RAD, distance: d };
    }
    const { azimuth, elevation } = opening();
    return poseWhole(azimuth, elevation, 1);
  };
  let lastShot: Shot | null = "overview";

  // --- ombres : le cadre de la carte d'ombre suit la caméra ---
  const toSun = new Vector3(0, 1, 0);
  const lit = { half: 0, at: new Vector3() };
  /** De loin, tout le site ; de près, ce qu'on regarde : les ombres restent nettes au pied d'un lit. */
  const focusShadow = () => {
    const r = reach();
    const seen = camera.position.distanceTo(controls.target) * 0.62;
    const half = Math.min(r, Math.max(16, seen));
    const at = half >= r * 0.85 ? new Vector3() : controls.target.clone().setY(0);
    const size = half >= r * 0.85 ? r : half;
    if (lit.half > 0 && Math.abs(size - lit.half) < lit.half * 0.25 && at.distanceTo(lit.at) < lit.half * 0.25) return;
    lit.half = size;
    lit.at.copy(at);
    sun.position.copy(at).addScaledVector(toSun, r * 2);
    sun.target.position.copy(at);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -size;
    cam.right = cam.top = size;
    cam.near = r * 0.4;
    cam.far = r * 3.6;
    cam.updateProjectionMatrix();
    // Le décalage suit la taille d'un texel d'ombre au sol : sans lui, les grands plats se rayent.
    sun.shadow.normalBias = ((2 * size) / sun.shadow.mapSize.x) * 2.4;
    renderer.shadowMap.needsUpdate = true;
  };

  // --- lumière ---
  const applyLight = () => {
    const ll = o.ll ?? DEFAULT_LL;
    const s = sunPosition(atHour(o.day, view.hour), ll);
    const alt = s.altitude / RAD;
    night = 1 - step(-7, 5, alt);
    const low = 1 - step(4, 26, alt);
    const up = step(-1.5, 9, alt);
    const r = reach();
    // La nuit, une lune haute au sud-est tient les volumes.
    const dir = night > 0.6 ? direction(40 * RAD, 48 * RAD) : new Vector3(Math.sin(s.azimuth) * Math.cos(s.altitude), Math.max(0.09, Math.sin(s.altitude)), -Math.cos(s.azimuth) * Math.cos(s.altitude)).normalize();
    toSun.copy(dir);
    lit.half = 0;
    focusShadow();
    if (night > 0.6) {
      sun.color.copy(LIGHT.moon);
      sun.intensity = 0.85;
    } else {
      sun.color.copy(LIGHT.noon).lerp(LIGHT.low, low * 0.85);
      sun.intensity = Math.PI * (0.16 + 0.98 * up) * (1 - night * 0.8);
    }
    hemi.color.copy(LIGHT.sky).lerp(LIGHT.night, night);
    hemi.groundColor.copy(LIGHT.bounce).lerp(LIGHT.nightBounce, night);
    hemi.intensity = Math.PI * (0.5 - 0.1 * night);
    fill.position.copy(dir).multiplyScalar(-r).setY(r * 0.5);
    fill.color.copy(LIGHT.sky);
    fill.intensity = 0.5 * (1 - night);
    renderer.toneMappingExposure = palette.dark ? 0.93 : 1.02;
    shared.night.value = night;
    shared.clayTint.value.copy(CLAY[palette.dark ? "dark" : "light"]);

    const day = palette.dark ? SKY.dayDark : SKY.dayLight;
    const dusk = (1 - step(1, 13, alt)) * (1 - night) * 0.75;
    const mixSky = (i: 0 | 1) => mixHex(mixHex(day[i], SKY.dusk[i], dusk), SKY.night[i], night);
    root.style.background = `linear-gradient(to bottom, ${mixSky(0)}, ${mixSky(1)})`;
    // Les étiquettes et les commandes posées sur l'image savent sur quel fond elles sont.
    root.dataset.night = night > 0.5 ? "true" : "false";
  };

  // --- transitions des lectures et du toit ---
  const goal = { clayWorld: 0, clayService: 0, clayCanvas: 0, open: 0 };
  const EASED = ["clayWorld", "clayService", "clayCanvas", "open"] as const;
  const applyView = (instant: boolean) => {
    goal.clayWorld = view.reading === "model" ? 0 : 0.9;
    goal.clayService = view.reading === "occupancy" ? 0.9 : 0;
    // En lecture Occupation, la toile porte la couleur de son remplissage : elle ne se retire pas.
    goal.clayCanvas = view.reading === "services" ? 0.9 : 0;
    goal.open = view.cut === null ? 0 : 1;
    applyLight();
    model.apply(view, palette, night);
    model.setSelected(place(selected), palette);
    if (instant || o.calm) for (const k of EASED) uniforms[k].value = goal[k];
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  };
  const place = (code: string | null) => (code === null ? null : (plan.places.find((p) => p.code === code) ?? null));

  /** Le toit dissous ne porte plus d'ombre : elle change quand il a disparu. */
  const roofShadow = () => {
    const open = uniforms.open.value >= 0.999;
    model.group.traverse((m) => {
      const mat = (m as Mesh).material as Material | undefined;
      if (mat?.userData?.roof) m.visible = !open;
    });
  };

  // --- boucle à la demande ---
  let raf = 0;
  let previous = 0;
  let growth = o.calm || software ? 1 : 0;
  let slow = software;
  let settle: ReturnType<typeof setTimeout> | null = null;
  let quality = 1;
  const ratio = () => Math.min(2, window.devicePixelRatio || 1);
  const setQuality = (q: number) => {
    if (q === quality) return;
    quality = q;
    renderer.setPixelRatio(ratio() * q);
  };

  function invalidate() {
    if (raf || disposed || lost || !visible) return;
    raf = requestAnimationFrame(frame);
  }

  const projected = new Vector3();
  const emitFrame = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const pts = anchors.map((a) => {
      projected.set(a.x, a.y, a.z).project(camera);
      const x = ((projected.x + 1) / 2) * w;
      const y = ((1 - projected.y) / 2) * h;
      return { id: a.id, x, y, shown: projected.z < 1 && x > 4 && x < w - 4 && y > 4 && y < h - 4 };
    });
    const v = camera.position.clone().sub(controls.target);
    o.onFrame(pts, Math.atan2(v.x, v.z));
  };

  function frame(now: number) {
    raf = 0;
    const dt = previous === 0 ? 1 / 60 : Math.min(0.1, (now - previous) / 1000);
    let busy = false;

    if (flight) {
      if (flight.start === 0) flight.start = now;
      const t = Math.min(1, (now - flight.start) / flight.ms);
      const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const { from, to } = flight;
      setPose(
        t >= 1
          ? to
          : {
              target: from.target.clone().lerp(to.target, k),
              azimuth: from.azimuth + (to.azimuth - from.azimuth) * k,
              elevation: from.elevation + (to.elevation - from.elevation) * k,
              distance: from.distance * Math.pow(to.distance / from.distance, k),
            },
      );
      if (t >= 1) flight = null;
      busy = true;
    }
    controls.autoRotate = spinning;
    if (!flight && controls.update(dt)) busy = true;
    if (spinning) busy = true;

    for (const k of EASED) {
      const d = goal[k] - uniforms[k].value;
      if (Math.abs(d) < 0.004) {
        if (d !== 0) {
          uniforms[k].value = goal[k];
          if (k === "open") renderer.shadowMap.needsUpdate = true;
        }
        continue;
      }
      uniforms[k].value += d * (1 - Math.exp(-dt * 9));
      busy = true;
    }
    if (growth < 1) {
      growth = Math.min(1, growth + dt / 1.5);
      shared.grow.value = growth;
      // Les ombres portées n'attendent pas : elles se posent quand les volumes sont debout.
      sun.shadow.intensity = step(0.72, 1, growth);
      busy = true;
    }
    roofShadow();
    if (!busy) focusShadow();

    // Pendant le mouvement, une machine lente rend une image plus légère ; au repos, la pleine.
    if (busy && slow) setQuality(0.6);
    // Le plan proche suit la distance : la profondeur garde sa finesse sur les nappes posées au sol.
    const near = Math.min(24, Math.max(0.3, camera.position.distanceTo(controls.target) * 0.06));
    if (Math.abs(near - camera.near) > camera.near * 0.1) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    const before = performance.now();
    renderer.render(scene, camera);
    if (busy && !software) {
      const cost = performance.now() - before;
      if (cost > 60) slow = true;
    }
    emitFrame();
    if (!shownOnce) {
      shownOnce = true;
      o.onShow();
    }
    previous = busy ? now : 0;
    if (settle) clearTimeout(settle);
    settle = null;
    if (busy) invalidate();
    else if (quality !== 1)
      settle = setTimeout(() => {
        setQuality(1);
        invalidate();
      }, 90);
  }

  // --- taille ---
  let size = { w: 0, h: 0 };
  let touched = false;
  /** Le cadre ou le site a changé : même angle, même échelle, de nouveau centré. */
  const reframeWhole = () => {
    if (!whole || flight) return;
    const p = poseNow();
    setPose(poseWhole(p.azimuth, p.elevation, whole.zoom));
  };
  const resize = () => {
    const w = Math.max(1, Math.round(root.clientWidth));
    const h = Math.max(1, Math.round(root.clientHeight));
    if (w === size.w && h === size.h) return;
    size = { w, h };
    renderer.setPixelRatio(ratio() * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Tant que personne n'a touché à la caméra, le site reste cadré.
    if (!touched && lastShot) setPose(poseOf(lastShot));
    else reframeWhole();
    // Changer la taille efface le canevas : on redessine dans la même image, sans clignotement.
    if (shownOnce && !lost && visible) {
      cancelAnimationFrame(raf);
      frame(performance.now());
    } else invalidate();
  };
  const measure = () => {
    height = plan.wings.length + plan.halls.length === 0 ? 6 : Math.max(8, plan.levels * LEVEL_H + 2, ...plan.halls.map((h) => h.crown));
    const r = reach();
    controls.minDistance = 7;
    controls.maxDistance = r * 6;
    camera.far = r * 9;
    camera.updateProjectionMatrix();
    shared.growFrom.value.set(plan.gateX, 0, plan.site.d / 2);
    shared.growSpan.value = r * 1.7;
  };
  measure();
  resize();
  setPose(poseOf("overview"));
  controls.update();

  controls.addEventListener("change", invalidate);
  controls.addEventListener("start", () => {
    touched = true;
    lastShot = null;
    // Un geste interrompt le vol ; s'il allait vers le site entier, on y reste.
    if (flight?.to.zoom !== undefined) {
      const p = poseNow();
      whole = { zoom: p.distance / poseWhole(p.azimuth, p.elevation, 1).distance, target: p.target, distance: p.distance };
    }
    flight = null;
  });

  controls.addEventListener("change", () => {
    if (flight) return;
    if (whole && controls.target.distanceToSquared(whole.target) < 1e-6) {
      // On a tourné ou zoomé : le site est recentré pour ce nouvel angle.
      const p = poseNow();
      const ratio = p.distance / whole.distance;
      setPose(poseWhole(p.azimuth, p.elevation, Math.abs(ratio - 1) < 1e-5 ? whole.zoom : whole.zoom * ratio));
      return;
    }
    // On a déplacé la vue : on tourne désormais autour de ce point, qui reste sur le site.
    whole = null;
    const { x, z } = model.terrain.half;
    const t = controls.target;
    t.set(Math.min(x, Math.max(-x, t.x)), Math.min(height, t.y), Math.min(z, Math.max(-z, t.z)));
  });

  // --- pointeur ---
  const ray = new Raycaster();
  const ndc = new Vector2();
  const aim = (e: PointerEvent): string | null => {
    const b = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const hit of ray.intersectObject(model.pick, false)) {
      const p = hit.instanceId === undefined ? undefined : plan.places[hit.instanceId];
      if (p && (view.cut === null || p.level <= view.cut)) return p.code;
    }
    return null;
  };
  let down: { x: number; y: number } | null = null;
  let hoverAt = 0;
  let hovered: string | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    // Un clic, pas la fin d'un glissement.
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && e.button === 0) o.onPick(aim(e));
    down = null;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || e.buttons !== 0) return;
    if (e.timeStamp - hoverAt < 60) return;
    hoverAt = e.timeStamp;
    const code = aim(e);
    if (code === hovered) return;
    hovered = code;
    canvas.style.cursor = code ? "pointer" : "grab";
    o.onHover(code);
  };
  const onLeave = () => {
    if (hovered === null) return;
    hovered = null;
    o.onHover(null);
  };
  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);

  // --- thème, visibilité, contexte ---
  const themeObserver = new MutationObserver(() => {
    palette = readPalette(root);
    rebuild(false);
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(root);
  const viewObserver = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) invalidate();
  });
  viewObserver.observe(canvas);
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    o.onLost();
  };
  const onRestored = () => {
    lost = false;
    shownOnce = false;
    applyLight();
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  function rebuild(reframe: boolean) {
    const old = model;
    model = buildModel(plan, shared, palette, uniforms);
    scene.add(model.group);
    old.dispose();
    measure();
    applyView(false);
    if (reframe) fly(poseOf(lastShot ?? "overview"), 700);
    else reframeWhole();
  }

  shared.grow.value = growth;
  if (growth < 1) sun.shadow.intensity = 0;
  applyView(true);

  return {
    setPlan(next) {
      const before = { ...model.terrain.half, form: plan.form };
      plan = next;
      if (!place(selected)) selected = null;
      const land = terrain(next);
      // On ne recadre que si le site a changé de taille ou de nature.
      const moved = before.form !== next.form || Math.abs(land.half.x - before.x) > 2 || Math.abs(land.half.z - before.z) > 2;
      land.geometry.dispose();
      rebuild(moved);
    },
    setView(next) {
      view = next;
      applyView(false);
    },
    setAnchors(next) {
      anchors = next;
      invalidate();
    },
    select(code, flyThere) {
      selected = code;
      const p = place(code);
      model.setSelected(p, palette);
      if (p && flyThere) {
        const now = poseNow();
        touched = true;
        lastShot = null;
        fly({ target: new Vector3(p.x, floorOf(p) + 1, p.z), azimuth: now.azimuth, elevation: Math.max(30 * RAD, Math.min(62 * RAD, now.elevation)), distance: Math.max(24, Math.max(p.w, p.d) * 4.2) });
      }
      invalidate();
    },
    shot(shot) {
      lastShot = shot;
      touched = false;
      fly(poseOf(shot));
    },
    flyTo(x, z, span) {
      const now = poseNow();
      touched = true;
      lastShot = null;
      fly({ target: new Vector3(x, 1, z), azimuth: now.azimuth, elevation: 34 * RAD, distance: Math.max(20, span * 3.4) });
    },
    orbit(yaw, pitchBy) {
      const p = flight ? { ...flight.to } : poseNow();
      const azimuth = p.azimuth + yaw;
      const elevation = Math.min(89 * RAD, Math.max(4 * RAD, p.elevation + pitchBy));
      touched = true;
      lastShot = null;
      fly(p.zoom === undefined ? { ...p, azimuth, elevation } : poseWhole(azimuth, elevation, p.zoom), 320);
    },
    zoom(factor) {
      const p = flight ? { ...flight.to } : poseNow();
      const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, p.distance * factor));
      touched = true;
      lastShot = null;
      fly(p.zoom === undefined ? { ...p, distance } : poseWhole(p.azimuth, p.elevation, (p.zoom * distance) / p.distance), 320);
    },
    spin(on) {
      spinning = on;
      invalidate();
    },
    wheel(on) {
      wheelOn = on;
    },
    touch(free) {
      canvas.style.touchAction = free ? "none" : "pan-y";
    },
    snapshot() {
      // On redessine puis on lit dans la foulée : le tampon n'est pas conservé.
      setQuality(1);
      renderer.render(scene, camera);
      return canvas.toDataURL("image/png");
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      if (settle) clearTimeout(settle);
      themeObserver.disconnect();
      sizeObserver.disconnect();
      viewObserver.disconnect();
      controls.dispose();
      canvas.removeEventListener("wheel", gateWheel, { capture: true });
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      model.dispose();
      sun.dispose();
      renderer.dispose();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
