// La scène d'un emblème : rendu, caméra, lumières, socle, et tout ce qui la
// relie à la page (thème, survol, visibilité, perte du contexte graphique).
//
// Chaque maquette (`radar`, `camp`, `mosaic`, `sandbox`) ne fait que poser ses
// formes sur le socle et dire comment elles bougent ; le reste est ici, une
// fois, pour que les quatre se présentent exactement de la même façon.

import {
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Quaternion,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { SectionKey } from "@/lib/nav";
import { PEDESTAL, VIEW } from "../model";
import { Kit, type Model, type Palette, TONE, mix, readPalette } from "./kit";
import { subscribe } from "./ticker";
import { buildRadar } from "./radar";
import { buildCamp } from "./camp";
import { buildMosaic } from "./mosaic";
import { buildSandbox } from "./sandbox";

export interface EmblemMount {
  canvas: HTMLCanvasElement;
  /** Contexte déjà obtenu par l'appelant : s'il n'y en a pas, ce module n'est même pas chargé. */
  gl: WebGL2RenderingContext;
  /** Racine de l'emblème : porte `data-section`, donc `--sec`. */
  root: HTMLElement;
  section: SectionKey;
  /** Une image est à l'écran : le dessin fixe peut s'effacer. */
  onShow: () => void;
  /** Plus rien de valable à l'écran (contexte perdu) : le dessin fixe revient. */
  onHide: () => void;
}

const BUILDERS: Record<SectionKey, (kit: Kit, parent: Group) => Model> = {
  anticipation: buildRadar,
  capacite: buildCamp,
  operations: buildMosaic,
  simulation: buildSandbox,
};

// Densité de rendu, plafonnée à 2 quel que soit l'écran. Avec une carte
// graphique, le carré est si petit qu'on le rend toujours à 2 : sur un écran
// ordinaire c'est un suréchantillonnage gratuit, qui garde les filets nets
// quand la carte grossit l'emblème au survol.
const MAX_PIXEL_RATIO = 2;

/**
 * Rendu logiciel : pas de carte graphique (poste virtualisé, bureau à
 * distance, pilote écarté), chaque pixel est calculé par le processeur. Mesuré
 * sur SwiftShader avec quatre emblèmes : en qualité pleine la page entière
 * tombe entre 14 et 24 images par seconde ; sans ombres portées ni
 * suréchantillonnage elle tient ses 55 à 60. La scène s'en tient alors à
 * cette qualité-là.
 */
function isSoftwareRenderer(gl: WebGL2RenderingContext): boolean {
  let name = String(gl.getParameter(gl.RENDERER) ?? "");
  // Chrome et Safari masquent le nom ; Firefox le donne ici et déconseille l'extension.
  if (/^(webkit webgl|mozilla)$/i.test(name.trim())) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "");
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Focale longue : presque une vue isométrique, pour coller au dessin fixe. */
const FOV = 14;

// Amplitudes de l'inclinaison vers le pointeur (radians). Vers le bas elle est
// plus courte : la maquette qui pique du nez grandit à l'écran, et son socle
// sortirait du carré.
const MAX_YAW = 0.4;
const MAX_PITCH_UP = 0.12;
const MAX_PITCH_DOWN = 0.06;

/** Durée d'animation à l'apparition, avant le repos, en secondes. */
const ACTIVE_SECONDS = 5;

const UP = new Vector3(0, 1, 0);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Ombre de contact sous le socle : une couronne dont l'opacité s'éteint vers le bord. */
function contactShadow(): BufferGeometry {
  const rings: [number, number][] = [
    [PEDESTAL.plateRadius * 0.86, 1],
    [PEDESTAL.plateRadius * 1.0, 0.7],
    [PEDESTAL.plateRadius * 1.05, 0.28],
    [PEDESTAL.plateRadius * 1.1, 0],
  ];
  const steps = 64;
  const positions: number[] = [];
  const colors: number[] = [];
  const push = (r: number, a: number, alpha: number) => {
    positions.push(r * Math.cos(a), 0, r * Math.sin(a));
    colors.push(1, 1, 1, alpha);
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const [r0, a0] = rings[k];
    const [r1, a1] = rings[k + 1];
    for (let s = 0; s < steps; s++) {
      const t0 = (s / steps) * Math.PI * 2;
      const t1 = ((s + 1) / steps) * Math.PI * 2;
      push(r0, t0, a0);
      push(r1, t1, a1);
      push(r1, t0, a1);
      push(r0, t0, a0);
      push(r0, t1, a0);
      push(r1, t1, a1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  return geometry;
}

/**
 * Monte la scène dans `canvas` et la fait vivre. Rend la fonction qui démonte
 * tout : boucle, écouteurs, observateurs, géométries, matières, contexte.
 */
export function mountEmblem({ canvas, gl, root, section, onShow, onHide }: EmblemMount): () => void {
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  const frugal = isSoftwareRenderer(gl);
  renderer.setPixelRatio(frugal ? Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1) : MAX_PIXEL_RATIO);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = !frugal;

  const scene = new Scene();
  const kit = new Kit();

  // --- caméra : calée sur la projection du dessin fixe (voir `model.ts`) ---
  const sa = Math.sin(VIEW.azimuth);
  const ca = Math.cos(VIEW.azimuth);
  const se = Math.sin(VIEW.elevation);
  const ce = Math.cos(VIEW.elevation);
  const towardEye = new Vector3(sa * ce, se, ca * ce);
  const screenUp = new Vector3(-sa * se, ce, -ca * se);
  const screenRight = new Vector3(ca, 0, -sa);
  const distance = 1 / VIEW.scale / (2 * Math.tan((FOV * Math.PI) / 360));
  const camera = new PerspectiveCamera(FOV, 1, distance - 4, distance + 4);
  const target = screenUp.clone().multiplyScalar((VIEW.originY - 0.5) / VIEW.scale);
  camera.position.copy(target).addScaledVector(towardEye, distance);
  camera.lookAt(target);

  // --- lumières : fixes dans la scène, la maquette tourne dessous ---
  const hemi = new HemisphereLight();
  const key = new DirectionalLight();
  key.position.set(-2.6, 4.9, 2.9);
  key.castShadow = !frugal;
  // 512 texels pour trois unités de large : plus d'un texel par pixel d'écran, inutile d'aller au-delà.
  key.shadow.mapSize.set(512, 512);
  key.shadow.camera.left = key.shadow.camera.bottom = -1.5;
  key.shadow.camera.right = key.shadow.camera.top = 1.5;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 11;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 2.5;
  // Contre-jour à la couleur de la section : il teinte les faces à l'ombre.
  const rim = new DirectionalLight();
  rim.position.set(4, 0.9, -2.9);
  scene.add(hemi, key, rim);

  const shadowMaterial = kit.plain(TONE.hi, { vertexAlpha: true });
  const shadow = kit.mesh(scene, kit.own(contactShadow()), shadowMaterial);
  shadow.position.y = -(PEDESTAL.height + PEDESTAL.plateHeight) - 0.004;

  // --- la maquette : socle commun + objet de la section ---
  const rig = new Group();
  scene.add(rig);
  const disc = kit.mesh(rig, kit.own(new CylinderGeometry(PEDESTAL.radius, PEDESTAL.radius, PEDESTAL.height, 72)), kit.matte(TONE.rail), "receive");
  disc.position.y = -PEDESTAL.height / 2;
  const plate = kit.mesh(rig, kit.own(new CylinderGeometry(PEDESTAL.plateRadius, PEDESTAL.plateRadius, PEDESTAL.plateHeight, 72)), kit.matte(TONE.section, { glow: 0.45 }));
  plate.position.y = -PEDESTAL.height - PEDESTAL.plateHeight / 2;
  // Un filet clair sur l'arête du disque : le chanfrein qui accroche la lumière.
  const lip = kit.mesh(rig, kit.own(new RingGeometry(PEDESTAL.radius - 0.022, PEDESTAL.radius, 72)), kit.plain(TONE.hi, { opacity: 0.16 }));
  lip.rotation.x = -Math.PI / 2;
  lip.position.y = 0.002;
  const model = BUILDERS[section](kit, rig);

  // --- thème ---
  const applyTheme = () => {
    const p: Palette = readPalette(root);
    kit.paint(p);
    // L'ombre de contact prend l'encre du thème ; `paint` vient de lui donner le clair.
    const [r, g, b] = p.ink;
    shadowMaterial.color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
    shadowMaterial.opacity = p.dark ? 0.5 : 0.2;
    // Sur fond clair, on creuse les ombres propres : un volume blanc sur une
    // carte blanche ne tient que par ses faces sombres.
    hemi.color.setRGB(1, 1, 1);
    const ground = p.dark ? 0.5 : 0.32;
    hemi.groundColor.setRGB(ground, ground, ground);
    hemi.intensity = Math.PI * 0.36;
    key.color.setRGB(1, 1, 1);
    key.intensity = Math.PI * 0.82;
    key.shadow.intensity = p.dark ? 0.8 : 0.7;
    const [sr, sg, sb] = mix(p.sec, p.hi, p.dark ? 0 : 0.15);
    rim.color.setRGB(sr / 255, sg / 255, sb / 255, SRGBColorSpace);
    rim.intensity = Math.PI * (p.dark ? 0.55 : 0.8);
  };
  applyTheme();
  const themeObserver = new MutationObserver(() => {
    applyTheme();
    redraw();
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  // --- taille : le carré suit la racine, quelle que soit la prop `size` ---
  let side = 0;
  const fit = () => {
    const next = Math.max(1, Math.round(root.clientWidth));
    // Redimensionner efface le canevas : on ne le fait que si la taille a vraiment changé.
    if (next === side) return;
    side = next;
    renderer.setSize(side, side, false);
  };
  fit();
  const sizeObserver = new ResizeObserver(() => {
    fit();
    redraw();
  });
  sizeObserver.observe(root);

  // --- survol : la maquette se tourne vers le pointeur, l'animation s'anime ---
  const host: HTMLElement = root.closest<HTMLElement>(".group") ?? root.parentElement ?? root;
  let hovered = false;
  let focused = false;
  let yawTarget = 0;
  let pitchTarget = 0;
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    hovered = true;
    rouse();
    const box = canvas.getBoundingClientRect();
    const area = host.getBoundingClientRect();
    yawTarget = clamp((e.clientX - (box.left + box.width / 2)) / (area.width / 2), -1, 1) * MAX_YAW;
    const dy = clamp((e.clientY - (box.top + box.height / 2)) / (area.height / 2), -1, 1);
    pitchTarget = dy * (dy < 0 ? MAX_PITCH_UP : MAX_PITCH_DOWN);
  };
  const onPointerLeave = () => {
    hovered = false;
    yawTarget = 0;
    pitchTarget = 0;
  };
  const onFocusIn = () => {
    focused = true;
    rouse();
  };
  const onFocusOut = () => {
    focused = false;
  };
  host.addEventListener("pointermove", onPointerMove, { passive: true });
  host.addEventListener("pointerleave", onPointerLeave, { passive: true });
  host.addEventListener("focusin", onFocusIn);
  host.addEventListener("focusout", onFocusOut);

  // --- boucle ---
  let disposed = false;
  let lost = false;
  let onScreen = false;
  let compiled = false;
  let shown = false;
  // Au repos, la scène garde son image et ne s'anime plus que survolée ou
  // focalisée. Rendu logiciel (pas de carte graphique) : tout de suite, quatre
  // scènes animées en continu occupant le processeur. Sinon après quelques
  // secondes : un mouvement qui ne s'arrête jamais distrait et ne se met pas
  // en pause (WCAG 2.2.2).
  let resting = false;
  let unsubscribe: (() => void) | null = null;
  let previous = 0;
  let clock = 0;
  let energy = 0;
  let yaw = 0;
  let pitch = 0;
  const qPitch = new Quaternion();
  const qYaw = new Quaternion();

  const tick = (now: number) => {
    const dt = previous === 0 ? 0 : Math.min(0.1, (now - previous) / 1000);
    previous = now;
    const ease = 1 - Math.exp(-dt * 5);
    energy += ((hovered || focused ? 1 : 0) - energy) * ease;
    yaw += (yawTarget - yaw) * ease;
    pitch += (pitchTarget - pitch) * ease;
    clock += dt * (1 + energy * 0.8);

    const sway = Math.sin(clock * 0.42) * (0.07 + 0.05 * energy);
    rig.quaternion.copy(qPitch.setFromAxisAngle(screenRight, pitch)).multiply(qYaw.setFromAxisAngle(UP, yaw + sway));
    rig.position.y = Math.sin(clock * 0.9) * 0.012;
    model.update(clock, energy);
    renderer.render(scene, camera);
    if (!shown) {
      shown = true;
      onShow();
    }
    if (!hovered && !focused && energy < 0.01 && (frugal || clock > ACTIVE_SECONDS)) {
      resting = true;
      sync();
    }
  };

  const sync = () => {
    const run = !disposed && !lost && onScreen && compiled && !resting;
    if (run && !unsubscribe) {
      previous = 0;
      unsubscribe = subscribe(tick);
    } else if (!run && unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  /** Sort la scène du repos (survol, focus). */
  const rouse = () => {
    if (!resting) return;
    resting = false;
    sync();
  };
  /** Au repos, la boucle ne tourne plus : un changement de thème ou de taille redessine l'image. */
  const redraw = () => {
    if (resting && shown && !lost && !disposed) renderer.render(scene, camera);
  };

  // Hors de l'écran, la scène ne coûte plus rien.
  const viewObserver = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    sync();
  });
  viewObserver.observe(canvas);

  // Contexte perdu (pilote relancé, trop de contextes) : on rend la main au
  // dessin fixe ; three.js remet la scène en état s'il revient.
  const onContextLost = () => {
    lost = true;
    shown = false;
    sync();
    onHide();
  };
  const onContextRestored = () => {
    lost = false;
    resting = false;
    sync();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  // Quand le pilote sait compiler en parallèle, les programmes sont préparés
  // hors de la boucle : la première image n'accroche pas. Sinon ils le seront
  // au premier rendu, comme d'habitude.
  const start = () => {
    compiled = true;
    sync();
  };
  if (gl.getExtension("KHR_parallel_shader_compile")) renderer.compileAsync(scene, camera).then(start, start);
  else start();

  return () => {
    disposed = true;
    sync();
    viewObserver.disconnect();
    themeObserver.disconnect();
    sizeObserver.disconnect();
    host.removeEventListener("pointermove", onPointerMove);
    host.removeEventListener("pointerleave", onPointerLeave);
    host.removeEventListener("focusin", onFocusIn);
    host.removeEventListener("focusout", onFocusOut);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    kit.dispose();
    key.dispose();
    renderer.dispose();
    // Les navigateurs plafonnent le nombre de contextes : on rend le nôtre
    // sans attendre le ramasse-miettes.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
