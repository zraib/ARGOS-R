// Palette, matières et géométries d'une scène d'emblème.
//
// Une matière ne porte pas une couleur mais un TON : une fonction de la
// palette lue dans les variables CSS. Quand le thème change, `paint()` repasse
// sur toutes les matières — la scène suit le thème sans être reconstruite.
// Le kit garde aussi la liste de tout ce qu'il a créé, pour tout libérer d'un
// coup au démontage.

import {
  BoxGeometry,
  type BufferGeometry,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  SRGBColorSpace,
  type Side,
} from "three";
import type { BoxSpec } from "../model";

export type RGB = readonly [number, number, number];

export interface Palette {
  dark: boolean;
  /** Couleur de la section (`--sec`). */
  sec: RGB;
  /** Le neutre le plus clair du thème, et son encre la plus sombre. */
  hi: RGB;
  ink: RGB;
  /** Ton du socle (`--line-strong`) et fond d'une carte (`--surface`). */
  rail: RGB;
  surface: RGB;
}

export type Tone = (p: Palette) => RGB;

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Couleurs d'ÉTAT (rouge `danger-500`, ambre `amber-500` de la palette
// Tailwind) : elles ne changent pas avec le thème et n'ont pas de variable
// CSS. Regroupées ici, comme le veut le design system pour ces exceptions.
const DANGER: RGB = [239, 68, 68];
const AMBER: RGB = [245, 158, 11];

/** Les tons de la famille. Mêmes mélanges que le dessin fixe (`EmblemArt`). */
export const TONE = {
  hi: (p) => p.hi,
  soft: (p) => mix(p.hi, p.ink, 0.12),
  mid: (p) => mix(p.hi, p.ink, 0.32),
  low: (p) => mix(p.hi, p.ink, 0.62),
  rail: (p) => p.rail,
  section: (p) => p.sec,
  sectionSoft: (p) => mix(p.hi, p.sec, 0.55),
  /** Verre teinté : baies, écran du radar. */
  glass: (p) => mix(mix(p.hi, p.ink, 0.3), p.sec, 0.55),
  screen: (p) => mix(p.surface, p.sec, 0.22),
  alert: () => DANGER,
  warn: () => AMBER,
} satisfies Record<string, Tone>;

function readTriplet(style: CSSStyleDeclaration, name: string, fallback: RGB): RGB {
  const parts = style.getPropertyValue(name).trim().split(/[\s,]+/).map(Number);
  return parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite) ? [parts[0], parts[1], parts[2]] : fallback;
}

/** Lit la palette là où l'emblème est posé : `--sec` dépend du `data-section` de la racine. */
export function readPalette(root: HTMLElement): Palette {
  const style = getComputedStyle(root);
  const dark = document.documentElement.classList.contains("dark");
  const fg = readTriplet(style, "--fg", dark ? [238, 242, 238] : [18, 25, 21]);
  const surface = readTriplet(style, "--surface", dark ? [24, 35, 31] : [255, 255, 255]);
  const bg = readTriplet(style, "--bg", dark ? [11, 17, 15] : [243, 245, 243]);
  return {
    dark,
    sec: readTriplet(style, "--sec", fg),
    hi: dark ? fg : surface,
    ink: dark ? bg : fg,
    rail: readTriplet(style, "--line-strong", mix(surface, fg, 0.2)),
    surface,
  };
}

type Paintable = MeshLambertMaterial | MeshBasicMaterial;

interface MatteOptions {
  /** Part de lumière propre (0 – 1) : garde un accent vif jusque dans l'ombre. */
  glow?: number;
  side?: Side;
  flat?: boolean;
}

interface PlainOptions {
  opacity?: number;
  side?: Side;
  /** L'opacité vient des sommets (attribut `color` à quatre composantes). */
  vertexAlpha?: boolean;
}

interface Disposable {
  dispose(): void;
}

export class Kit {
  private readonly painted: { material: Paintable; tone: Tone }[] = [];
  private readonly owned = new Set<Disposable>();
  private unit: BoxGeometry | null = null;

  /** Matière mate, éclairée. */
  matte(tone: Tone, { glow = 0, side = FrontSide, flat = false }: MatteOptions = {}): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ side, flatShading: flat, emissiveIntensity: glow });
    this.painted.push({ material, tone });
    this.owned.add(material);
    return material;
  }

  /** Aplat non éclairé : tracés d'écran, halos, verre. */
  plain(tone: Tone, { opacity = 1, side = FrontSide, vertexAlpha = false }: PlainOptions = {}): MeshBasicMaterial {
    const translucent = opacity < 1 || vertexAlpha;
    const material = new MeshBasicMaterial({ side, opacity, transparent: translucent, depthWrite: !translucent, vertexColors: vertexAlpha });
    this.painted.push({ material, tone });
    this.owned.add(material);
    return material;
  }

  /** Enregistre une géométrie (ou tout objet à libérer) et la rend. */
  own<T extends Disposable>(thing: T): T {
    this.owned.add(thing);
    return thing;
  }

  mesh(parent: Object3D, geometry: BufferGeometry, material: Paintable, shadow: "cast" | "receive" | "both" | "none" = "none"): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadow === "cast" || shadow === "both";
    mesh.receiveShadow = shadow === "receive" || shadow === "both";
    parent.add(mesh);
    return mesh;
  }

  /** Pavé droit : un seul cube unité, mis à l'échelle — une géométrie pour tous. */
  box(parent: Object3D, b: BoxSpec, material: Paintable, shadow: "cast" | "receive" | "both" | "none" = "both"): Mesh {
    this.unit ??= this.own(new BoxGeometry(1, 1, 1));
    const mesh = this.mesh(parent, this.unit, material, shadow);
    mesh.scale.set(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
    mesh.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    return mesh;
  }

  /** Recolore toutes les matières d'après la palette du thème courant. */
  paint(palette: Palette): void {
    for (const { material, tone } of this.painted) {
      const [r, g, b] = tone(palette);
      material.color.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
      if (material instanceof MeshLambertMaterial && material.emissiveIntensity > 0) material.emissive.copy(material.color);
    }
  }

  dispose(): void {
    this.owned.forEach((thing) => thing.dispose());
    this.owned.clear();
    this.painted.length = 0;
  }
}

/** Ce qu'une maquette expose à la scène : son animation, image par image. */
export interface Model {
  /** `t` : temps de la scène en secondes (il s'accélère un peu au survol) ; `energy` : 0 au repos, 1 au survol. */
  update(t: number, energy: number): void;
}
