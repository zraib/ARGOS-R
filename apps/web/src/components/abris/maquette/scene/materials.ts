// Les matières de la maquette : mates, sans texture, couleur dans les sommets.
//
// Trois effets sont greffés sur le shader standard de three.js, pilotés par des
// uniformes partagés :
//   — `clay`  : la matière se retire vers un blanc de plâtre (on lit alors ce
//     qui garde sa couleur) ;
//   — `open`  : un toit se dissout grain par grain quand on l'ouvre, sans
//     passer par la transparence et ses erreurs de tri ;
//   — `grow`  : la maquette sort de terre, du portail vers le fond ;
//   — `night` : fenêtres et toiles s'éclairent de l'intérieur.

import { Color, DoubleSide, FrontSide, MeshLambertMaterial, type Side, Vector3 } from "three";
import { LIGHT } from "./palette";

export interface Uniform<T> {
  value: T;
}

export class Shared {
  grow: Uniform<number> = { value: 1 };
  growFrom: Uniform<Vector3> = { value: new Vector3() };
  growSpan: Uniform<number> = { value: 1 };
  night: Uniform<number> = { value: 0 };
  clayTint: Uniform<Color> = { value: new Color(0xffffff) };
  lamp: Uniform<Color> = { value: LIGHT.lamp.clone() };
}

export interface MatterOptions {
  clay?: Uniform<number>;
  open?: Uniform<number>;
  /** Force de la lumière intérieure, la nuit. */
  glow?: number;
  /** Hauteur du faîte d'une toile éclairée du dedans ; seules les instances qui portent `aLit` s'allument. */
  lit?: number;
  side?: Side;
  opacity?: number;
  vertexColors?: boolean;
}

export function matter(shared: Shared, o: MatterOptions = {}): MeshLambertMaterial {
  const translucent = o.opacity !== undefined && o.opacity < 1;
  const material = new MeshLambertMaterial({
    vertexColors: o.vertexColors ?? true,
    side: o.side ?? FrontSide,
    transparent: translucent,
    opacity: o.opacity ?? 1,
    depthWrite: !translucent,
  });
  const defines = [o.clay ? "M_CLAY" : "", o.open ? "M_OPEN" : "", o.glow ? "M_GLOW" : "", o.lit ? "M_LIT" : ""].filter(Boolean);
  const head = defines.map((d) => `#define ${d}\n`).join("");
  const glow = { value: o.glow ?? 0 };
  const ridge = { value: o.lit ?? 1 };
  material.customProgramCacheKey = () => `maquette:${defines.join("+")}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uGrow: shared.grow,
      uGrowFrom: shared.growFrom,
      uGrowSpan: shared.growSpan,
      uNight: shared.night,
      uClayTint: shared.clayTint,
      uLamp: shared.lamp,
      uGlow: glow,
      uRidge: ridge,
      uClay: o.clay ?? { value: 0 },
      uOpen: o.open ?? { value: 0 },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
${head}uniform float uGrow; uniform vec3 uGrowFrom; uniform float uGrowSpan; uniform float uOpen;
#ifdef M_LIT
attribute float aLit; varying float vLit; uniform float uRidge;
#endif`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
#ifdef M_LIT
// La lampe pend à mi-hauteur : la lumière s'épuise vers le faîte.
vLit = aLit * (1.25 - 0.85 * smoothstep(0.2, 1.0, position.y / uRidge));
#endif
if (uGrow < 1.0) {
  vec4 gp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  gp = instanceMatrix * gp;
  #endif
  gp = modelMatrix * gp;
  float at = clamp(distance(gp.xz, uGrowFrom.xz) / uGrowSpan, 0.0, 1.0);
  float t = clamp((uGrow * 1.7 - at) / 0.7, 0.0, 1.0);
  t = 1.0 - pow(1.0 - t, 3.0);
  transformed.y *= max(t, 0.0001);
}
#ifdef M_OPEN
transformed.y += uOpen * uOpen * 3.0;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
${head}uniform float uNight; uniform vec3 uClayTint; uniform float uClay; uniform float uOpen; uniform vec3 uLamp; uniform float uGlow;
#ifdef M_LIT
varying float vLit;
#endif`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
#ifdef M_OPEN
if (uOpen > 0.0 && uOpen >= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
#endif
#ifdef M_CLAY
diffuseColor.rgb = mix(diffuseColor.rgb, uClayTint * (0.55 + 0.45 * dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), uClay);
#endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#ifdef M_GLOW
float glow = uNight * uGlow;
#ifdef M_LIT
glow *= vLit;
#endif
// Plus vive de face que de biais : une toile éclairée du dedans garde ses plis.
glow *= 0.38 + 0.62 * abs(dot(normal, normalize(vViewPosition)));
totalEmissiveRadiance += uLamp * glow * (0.35 + 0.65 * diffuseColor.rgb);
#endif`,
      );
  };
  return material;
}

export const BOTH = DoubleSide;
