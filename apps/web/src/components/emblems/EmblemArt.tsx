// Dessin fixe des emblèmes : les quatre maquettes en SVG, vues du même point
// que la scène animée (cotes et point de vue dans `model.ts`).
//
// C'est l'image de référence : celle des accueils de section, celle qu'on voit
// avant que la scène soit prête, sans WebGL, ou quand l'utilisateur a demandé
// moins de mouvement. Elle doit donc se suffire.
//
// Aucune couleur écrite ici : tout vient de `--sec` (la section), de `--em-hi`
// et `--em-ink` (le neutre le plus clair et l'encre du thème, posés par
// `SectionEmblem`) et de `--line-strong` (le socle). Les volumes sont un aplat
// sur lequel on pose des voiles : un voile d'encre pour une face à l'ombre, un
// voile de couleur pour le contre-jour — pas de dégradé, donc pas d'`id` à
// partager entre les emblèmes d'une même page.

import type { ReactNode } from "react";
import type { SectionKey } from "@/lib/nav";
import { type BoxSpec, CAMP, MOSAIC, PEDESTAL, RADAR, SANDBOX, type TileTone, VIEW, antennaPoint, orbitPoint, reflectorPoint } from "./model";

type V3 = readonly [number, number, number];

const S = VIEW.scale * 100;
const OX = VIEW.originX * 100;
const OY = VIEW.originY * 100;
const SA = Math.sin(VIEW.azimuth);
const CA = Math.cos(VIEW.azimuth);
const SE = Math.sin(VIEW.elevation);
const CE = Math.cos(VIEW.elevation);
/** Direction de l'observateur : sert à trier ce qui est devant de ce qui est derrière. */
const EYE: V3 = [SA * CE, SE, CA * CE];

const r2 = (v: number) => Math.round(v * 100) / 100;
const px = (x: number, z: number) => OX + S * (x * CA - z * SA);
const py = (x: number, y: number, z: number) => OY - S * (y * CE - (x * SA + z * CA) * SE);
const at = (p: V3) => `${r2(px(p[0], p[2]))},${r2(py(p[0], p[1], p[2]))}`;
const pts = (...p: V3[]) => p.map(at).join(" ");
/** Extrémités d'un trait entre deux points de la maquette. */
const seg = (a: V3, b: V3) => ({ x1: r2(px(a[0], a[2])), y1: r2(py(a[0], a[1], a[2])), x2: r2(px(b[0], b[2])), y2: r2(py(b[0], b[1], b[2])) });
/** Centre d'un rond dessiné dans le plan de l'image. */
const spot = (p: V3) => ({ cx: r2(px(p[0], p[2])), cy: r2(py(p[0], p[1], p[2])) });
const depth = (p: V3) => p[0] * EYE[0] + p[1] * EYE[1] + p[2] * EYE[2];

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/* ------------------------------------------------------------------ couleurs */

const sec = (a = 1) => (a === 1 ? "rgb(var(--sec))" : `rgb(var(--sec) / ${a})`);
const hi = (a = 1) => (a === 1 ? "rgb(var(--em-hi))" : `rgb(var(--em-hi) / ${a})`);
const ink = (a: number) => `rgb(var(--em-ink) / ${a})`;
const RAIL = "rgb(var(--line-strong))";
const SURFACE = "rgb(var(--surface))";
// Couleurs d'état : classes Tailwind, jamais une valeur.
const ALERT = "fill-danger-500";
const WARN = "fill-amber-500";

/** Un aplat : une couleur issue des variables, ou une classe pour une couleur d'état. */
type Fill = { fill: string } | { className: string };
const f = (fill: string): Fill => ({ fill });

/** Peinture d'un volume : aplats de fond, puis voiles par face. */
interface Paint {
  base: Fill[];
  top?: Fill;
  left?: Fill;
  right?: Fill[];
}

// La lumière vient du haut à gauche : dessus clair, face gauche à peine
// voilée, face droite à l'ombre et teintée par le contre-jour de la section.
const PAINT: Record<TileTone | "mid", Paint> = {
  plain: { base: [f(hi())], left: f(ink(0.13)), right: [f(ink(0.3)), f(sec(0.22))] },
  soft: { base: [f(hi()), f(ink(0.12))], left: f(ink(0.12)), right: [f(ink(0.28)), f(sec(0.2))] },
  mid: { base: [f(hi()), f(ink(0.32))], left: f(ink(0.14)), right: [f(ink(0.3)), f(sec(0.16))] },
  section: { base: [f(sec())], top: f(hi(0.22)), right: [f(ink(0.28))] },
  sectionSoft: { base: [f(hi()), f(sec(0.55))], left: f(ink(0.1)), right: [f(ink(0.3))] },
  alert: { base: [{ className: ALERT }], top: f(hi(0.18)), right: [f(ink(0.28))] },
};

/* -------------------------------------------------------------------- formes */

/** Pavé droit : silhouette, puis voiles du dessus, de la face gauche (+z) et de la droite (+x). */
function Box({ b, paint }: { b: BoxSpec; paint: Paint }) {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const outline = pts([x0, y1, z1], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  const top = pts([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]);
  const left = pts([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  const right = pts([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  return (
    <>
      {paint.base.map((fill, k) => (
        <polygon key={`b${k}`} points={outline} {...fill} />
      ))}
      {paint.top && <polygon points={top} {...paint.top} />}
      {paint.left && <polygon points={left} {...paint.left} />}
      {paint.right?.map((fill, k) => (
        <polygon key={`r${k}`} points={right} {...fill} />
      ))}
    </>
  );
}

/** Cercle horizontal : vu d'ici, une ellipse deux fois plus large que haute. */
function ring(c: V3, r: number) {
  return { cx: r2(px(c[0], c[2])), cy: r2(py(c[0], c[1], c[2])), rx: r2(r * S), ry: r2(r * S * SE) };
}

/** Flanc visible d'un cylindre vertical d'axe (x, z), de `y0` à `y1`. */
function wall(r: number, y0: number, y1: number, x = 0, z = 0) {
  const cx = px(x, z);
  const rx = r * S;
  return `M${r2(cx - rx)},${r2(py(x, y1, z))}V${r2(py(x, y0, z))}A${r2(rx)},${r2(rx * SE)} 0 0 0 ${r2(cx + rx)},${r2(py(x, y0, z))}V${r2(py(x, y1, z))}Z`;
}

/** Point d'un cercle horizontal à l'angle `a` (sens horaire vu du dessus). */
const polar = (r: number, a: number, y = 0, x = 0, z = 0): V3 => [x + r * Math.cos(a), y, z + r * Math.sin(a)];

/** Secteur d'un disque horizontal centré sur l'axe, de l'angle `a0` à `a1`. */
function sector(r: number, y: number, a0: number, a1: number) {
  return `M${at([0, y, 0])}L${at(polar(r, a0, y))}A${r2(r * S)},${r2(r * S * SE)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(polar(r, a1, y))}Z`;
}

/** Le socle commun, et son ombre de contact. */
function Pedestal() {
  const { radius, height, plateRadius, plateHeight } = PEDESTAL;
  const under = -(height + plateHeight);
  return (
    <>
      <ellipse {...ring([0, under - 0.04, 0], plateRadius + 0.06)} fill={ink(0.06)} />
      <ellipse {...ring([0, under - 0.02, 0], plateRadius + 0.02)} fill={ink(0.1)} />
      <path d={wall(plateRadius, under, -height)} fill={sec()} />
      <path d={wall(plateRadius, under, -height)} fill={ink(0.3)} />
      <ellipse {...ring([0, -height, 0], plateRadius)} fill={sec()} />
      <path d={wall(radius, -height, 0)} fill={RAIL} />
      <path d={wall(radius, -height, 0)} fill={ink(0.22)} />
      <ellipse {...ring([0, 0, 0], radius)} fill={RAIL} />
      <ellipse {...ring([0, 0, 0], radius - 0.012)} fill="none" stroke={hi(0.16)} strokeWidth={0.8} />
    </>
  );
}

/* ------------------------------------------------------------------ Anticipation */

function RadarArt() {
  const { scope, rings, sweepSpan, sweepAt, blips, blipRadius, hub, mast, reflector } = RADAR;
  const top = scope.height;
  const reach = rings[rings.length - 1];
  const mastWidth = mast.radius * 2 * S;
  // Réflecteur : le bord du haut d'une extrémité à l'autre, puis celui du bas en sens inverse.
  const { span, y0, y1, ribs, feed } = reflector;
  const sweepOf = (y: number) => Array.from({ length: 13 }, (_, k) => reflectorPoint(sweepAt, -span / 2 + (k / 12) * span, y));
  const panel = pts(...sweepOf(y1), ...sweepOf(y0).reverse());
  const horn = antennaPoint(sweepAt, feed.reach, y0 + feed.rise, 0);
  return (
    <>
      <path d={wall(scope.radius, 0, top)} fill={ink(0.45)} />
      <ellipse {...ring([0, top, 0], scope.radius)} fill={SURFACE} />
      <ellipse {...ring([0, top, 0], scope.radius)} fill={sec(0.22)} stroke={sec(0.5)} strokeWidth={0.7} />
      {[0, Math.PI / 2].map((a) => (
        <line key={a} {...seg(polar(reach, a, top), polar(reach, a + Math.PI, top))} stroke={sec(0.28)} strokeWidth={0.6} />
      ))}
      {rings.map((r, k) => (
        <ellipse key={r} {...ring([0, top, 0], r)} fill="none" stroke={sec(0.5 + k * 0.12)} strokeWidth={1.15} />
      ))}
      {/* Faisceau : des secteurs emboîtés font le dégradé de la traînée. */}
      {[1, 0.66, 0.38, 0.16].map((part) => (
        <path key={part} d={sector(reach, top, sweepAt - sweepSpan * part, sweepAt)} fill={sec(0.18)} />
      ))}
      <line {...seg([0, top, 0], polar(reach, sweepAt, top))} stroke={sec()} strokeWidth={1.3} strokeLinecap="round" />
      {blips.map((b, k) => {
        const fresh = k === 0;
        return (
          <g key={k}>
            {fresh && <ellipse {...ring(polar(b.r, b.a, top), blipRadius * 2.1)} fill={sec(0.3)} />}
            <ellipse {...ring(polar(b.r, b.a, top), blipRadius * (fresh ? 1.3 : 1))} {...(b.warn ? { className: WARN } : { fill: sec() })} opacity={fresh || b.warn ? 1 : 0.55} />
          </g>
        );
      })}
      {/* Antenne : moyeu, mât, réflecteur creux tourné vers le faisceau, cornet. */}
      <path d={wall(hub.radius, top, top + hub.height)} fill={hi()} />
      <path d={wall(hub.radius, top, top + hub.height)} fill={ink(0.26)} />
      <ellipse {...ring([0, top + hub.height, 0], hub.radius)} fill={hi()} />
      <line {...seg([0, top + hub.height, 0], [0, mast.top, 0])} stroke={hi()} strokeWidth={r2(mastWidth)} />
      <line {...seg([0, top + hub.height, 0], [0, mast.top, 0])} stroke={ink(0.3)} strokeWidth={r2(mastWidth / 2)} transform={`translate(${r2(mastWidth / 4)})`} />
      <polygon points={panel} fill={hi()} />
      <polygon points={panel} fill={ink(0.16)} />
      <polygon points={panel} fill={sec(0.16)} stroke={sec()} strokeWidth={1.1} strokeLinejoin="round" />
      {ribs.map((r) => (
        <line key={r} {...seg(reflectorPoint(sweepAt, r * span, y0), reflectorPoint(sweepAt, r * span, y1))} stroke={sec(0.6)} strokeWidth={0.6} />
      ))}
      <line {...seg(antennaPoint(sweepAt, 0, y0, 0), horn)} stroke={ink(0.6)} strokeWidth={0.9} strokeLinecap="round" />
      <circle {...spot(horn)} r={r2(feed.radius * S)} fill={sec()} />
    </>
  );
}

/* ---------------------------------------------------------------------- Capacité */

function CampArt() {
  const { hospital, roof, cross, windows, tent, crates, crateTop, helipad, flag } = CAMP;
  const zf = hospital.z1;
  const xf = hospital.x1;
  const xm = (tent.x0 + tent.x1) / 2;
  const leg = helipad.h * 0.62;
  const pad = (x: number, z: number): V3 => [helipad.x + x, 0, helipad.z + z];
  const staffTop: V3 = [flag.x, flag.top, flag.z];
  // Le fanion se présente de face : il flotte dans la direction « droite de l'image ».
  const fly: V3 = [CA * flag.fly, -flag.hoist / 2, -SA * flag.fly];
  return (
    <>
      {/* Aire de poser, peinte au sol. */}
      <ellipse {...ring([helipad.x, 0, helipad.z], helipad.radius - helipad.width / 2)} fill="none" stroke={sec()} strokeWidth={r2(helipad.width * S)} />
      {[
        [pad(-leg, -helipad.h), pad(-leg, helipad.h)],
        [pad(leg, -helipad.h), pad(leg, helipad.h)],
        [pad(-leg, 0), pad(leg, 0)],
      ].map(([a, b], k) => (
        <line key={k} {...seg(a, b)} stroke={sec()} strokeWidth={r2(helipad.width * S)} />
      ))}

      {/* Hôpital. */}
      <Box b={hospital} paint={PAINT.plain} />
      <polygon
        points={pts(
          [cross.x - cross.arm, cross.y - cross.bar, zf],
          [cross.x - cross.bar, cross.y - cross.bar, zf],
          [cross.x - cross.bar, cross.y - cross.arm, zf],
          [cross.x + cross.bar, cross.y - cross.arm, zf],
          [cross.x + cross.bar, cross.y - cross.bar, zf],
          [cross.x + cross.arm, cross.y - cross.bar, zf],
          [cross.x + cross.arm, cross.y + cross.bar, zf],
          [cross.x + cross.bar, cross.y + cross.bar, zf],
          [cross.x + cross.bar, cross.y + cross.arm, zf],
          [cross.x - cross.bar, cross.y + cross.arm, zf],
          [cross.x - cross.bar, cross.y + cross.bar, zf],
          [cross.x - cross.arm, cross.y + cross.bar, zf],
        )}
        fill={sec()}
      />
      {windows.z.map((z) => (
        <polygon key={z} points={pts([xf, windows.y0, z + windows.width / 2], [xf, windows.y0, z - windows.width / 2], [xf, windows.y1, z - windows.width / 2], [xf, windows.y1, z + windows.width / 2])} fill={sec(0.6)} />
      ))}
      <Box b={roof} paint={PAINT.soft} />
      <line {...seg([flag.x, flag.base, flag.z], staffTop)} stroke={hi()} strokeWidth={0.9} />
      <polygon points={pts(staffTop, add(staffTop, fly), add(staffTop, [0, -flag.hoist, 0]))} fill={sec()} />

      {/* Tente : pan à l'ombre, puis pignon et son entrée. */}
      <polygon points={pts([tent.x1, 0, tent.z1], [tent.x1, 0, tent.z0], [xm, tent.height, tent.z0], [xm, tent.height, tent.z1])} fill={sec()} />
      <polygon points={pts([tent.x1, 0, tent.z1], [tent.x1, 0, tent.z0], [xm, tent.height, tent.z0], [xm, tent.height, tent.z1])} fill={ink(0.3)} />
      <polygon points={pts([tent.x0, 0, tent.z1], [tent.x1, 0, tent.z1], [xm, tent.height, tent.z1])} fill={sec()} />
      <polygon points={pts([tent.x0, 0, tent.z1], [tent.x1, 0, tent.z1], [xm, tent.height, tent.z1])} fill={hi(0.14)} />
      <polygon points={pts([xm - tent.door.half, 0, tent.z1], [xm + tent.door.half, 0, tent.z1], [xm, tent.door.height, tent.z1])} fill={ink(0.62)} />

      {/* Caisses. */}
      {crates.map((c) => (
        <Box key={c.x0} b={c} paint={PAINT.mid} />
      ))}
      <Box b={crateTop} paint={PAINT.section} />
    </>
  );
}

/* -------------------------------------------------------------------- Opérations */

function MosaicArt() {
  const { pitch, tile, tiles, hot, pin, pulse } = MOSAIC;
  const cells = tiles
    .flatMap((row, j) => row.map((t, i) => ({ ...t, x: (i - 1) * pitch, z: (j - 1) * pitch })))
    .sort((a, b) => depth([a.x, 0, a.z]) - depth([b.x, 0, b.z]));
  const hx = (hot.i - 1) * pitch;
  const hz = (hot.j - 1) * pitch;
  const hotTop = tiles[hot.j][hot.i].h;
  // Repère : dans le plan de l'image, une goutte — un cercle et ses deux tangentes jusqu'à la pointe.
  const tipX = px(hx, hz);
  const tipY = py(hx, hotTop + pin.gap, hz);
  const headY = py(hx, hotTop + pin.gap + pin.rise, hz);
  const R = pin.head * S;
  const k = R / (tipY - headY);
  const tx = R * Math.sqrt(1 - k * k);
  const ty = headY + R * k;
  return (
    <>
      {cells.map((c) => (
        <g key={`${c.x}:${c.z}`}>
          {/* Les ondes passent sous la tuile chaude : elle les coupe là où elles la croiseraient. */}
          {c.x === hx && c.z === hz && (
            <>
              <ellipse {...ring([hx, hotTop, hz], pulse.to * 0.92)} fill="none" className="stroke-danger-500" strokeOpacity={0.45} strokeWidth={0.9} />
              <ellipse {...ring([hx, hotTop, hz], pulse.to * 0.62)} fill="none" className="stroke-danger-500" strokeOpacity={0.9} strokeWidth={1.1} />
            </>
          )}
          <Box b={{ x0: c.x - tile / 2, x1: c.x + tile / 2, y0: 0, y1: c.h, z0: c.z - tile / 2, z1: c.z + tile / 2 }} paint={PAINT[c.tone]} />
        </g>
      ))}
      <path d={`M${r2(tipX)},${r2(tipY)}L${r2(tipX - tx)},${r2(ty)}A${r2(R)},${r2(R)} 0 1 1 ${r2(tipX + tx)},${r2(ty)}Z`} fill={sec()} />
      <path d={`M${r2(tipX)},${r2(tipY)}L${r2(tipX + tx)},${r2(ty)}A${r2(R)},${r2(R)} 0 0 0 ${r2(tipX)},${r2(headY - R)}Z`} fill={ink(0.18)} />
      <circle cx={r2(tipX)} cy={r2(headY)} r={r2(pin.dot * S)} fill={hi()} />
    </>
  );
}

/* -------------------------------------------------------------------- Simulation */

function SandboxArt() {
  const { half: h, lift, terrain, plume, orbit } = SANDBOX;
  const y0 = lift;
  const y1 = lift + h * 2;
  const n = terrain.heights.length;
  const g = (k: number) => -terrain.half + (k / (n - 1)) * 2 * terrain.half;
  const alt = (j: number, i: number) => y0 + terrain.base + terrain.heights[j][i];
  const T = terrain.half;

  // Facettes du relief : plus la pente tourne le dos à la lumière, plus le voile est dense.
  const light = unit([-2.6, 4.9, 2.9]);
  const facets: ReactNode[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a: V3 = [g(i), alt(j, i), g(j)];
      const b: V3 = [g(i + 1), alt(j, i + 1), g(j)];
      const c: V3 = [g(i + 1), alt(j + 1, i + 1), g(j + 1)];
      const d: V3 = [g(i), alt(j + 1, i), g(j + 1)];
      const normal = unit(vcross(add(d, b, -1), add(c, a, -1)));
      const lit = normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2];
      const shade = Math.round(Math.min(0.5, Math.max(0.03, (0.84 - lit) * 1.5)) * 100) / 100;
      facets.push(<polygon key={`f${j}${i}`} points={pts(a, b, c, d)} fill={hi()} />, <polygon key={`s${j}${i}`} points={pts(a, b, c, d)} fill={ink(shade)} />);
    }
  }
  const frontSkirt = pts([-T, y0, T], [T, y0, T], ...Array.from({ length: n }, (_, k): V3 => [g(n - 1 - k), alt(n - 1, n - 1 - k), T]));
  const rightSkirt = pts([T, y0, T], [T, y0, -T], ...Array.from({ length: n }, (_, k): V3 => [T, alt(k, n - 1), g(k)]));

  // Anneau d'orbite : la moitié du fond passe derrière le cube, l'autre devant.
  const steps = 72;
  const loop = Array.from({ length: steps }, (_, k) => orbitPoint((k / steps) * Math.PI * 2));
  const centre: V3 = [0, orbit.y, 0];
  const near = loop.map((p) => depth(add(p, centre, -1)) >= 0);
  const start = near.findIndex((v, k) => v && !near[(k + steps - 1) % steps]);
  const count = near.filter(Boolean).length;
  // Les deux tracés partagent leurs points d'extrémité : l'anneau reste fermé.
  const arc = (from: number, length: number) => Array.from({ length: length + 1 }, (_, k) => loop[(from + k + steps) % steps]);
  const front = arc(start - 1, count + 1);
  const back = arc(start + count, steps - count - 1);
  const bead: V3 = orbitPoint(orbit.beadAt);

  const corner = (sx: number, sy: number, sz: number): V3 => [sx * h, sy > 0 ? y1 : y0, sz * h];
  const edge = (a: V3, b: V3, key: string, faint = false) => <line key={key} {...seg(a, b)} stroke={sec(faint ? 0.42 : 1)} strokeWidth={faint ? 0.8 : 1.25} strokeLinecap="round" />;
  return (
    <>
      <polyline points={pts(...back)} fill="none" stroke={sec(0.6)} strokeWidth={1} />
      {/* Fond du cube et arêtes arrière, vus à travers le verre. */}
      <polygon points={pts(corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1))} fill={sec(0.2)} />
      {edge(corner(-1, -1, -1), corner(1, -1, -1), "bx", true)}
      {edge(corner(-1, -1, -1), corner(-1, -1, 1), "bz", true)}
      {edge(corner(-1, -1, -1), corner(-1, 1, -1), "by", true)}
      {/* Relief. */}
      {facets}
      <polygon points={frontSkirt} fill={hi()} />
      <polygon points={frontSkirt} fill={ink(0.16)} />
      <polygon points={rightSkirt} fill={hi()} />
      <polygon points={rightSkirt} fill={ink(0.34)} />
      <polygon points={rightSkirt} fill={sec(0.2)} />
      {/* Panache : il monte de la source et s'élargit sous le vent. */}
      <ellipse {...ring([plume.x, y0 + plume.y, plume.z], 0.06)} className={WARN} />
      {[0.12, 0.34, 0.56, 0.78, 0.97].map((p) => (
        <circle key={p} {...spot([plume.x - plume.drift * p ** 1.4, y0 + plume.y + plume.rise * p, plume.z - 0.08 * p])} r={r2((plume.from + (plume.to - plume.from) * p) * S * (p > 0.9 ? 0.8 : 1))} fill={sec(r2(1 - p * 0.5))} />
      ))}
      {/* Verre : trois faces tournées vers l'observateur, puis les arêtes vives. */}
      <polygon points={pts(corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1))} fill={sec(0.1)} />
      <polygon points={pts(corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1))} fill={sec(0.07)} />
      <polygon points={pts(corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1))} fill={sec(0.15)} />
      {edge(corner(-1, 1, -1), corner(1, 1, -1), "t1")}
      {edge(corner(-1, 1, -1), corner(-1, 1, 1), "t2")}
      {edge(corner(1, 1, 1), corner(1, 1, -1), "t3")}
      {edge(corner(1, 1, 1), corner(-1, 1, 1), "t4")}
      {edge(corner(1, 1, 1), corner(1, -1, 1), "v1")}
      {edge(corner(-1, 1, 1), corner(-1, -1, 1), "v2")}
      {edge(corner(1, 1, -1), corner(1, -1, -1), "v3")}
      {edge(corner(-1, -1, 1), corner(1, -1, 1), "f1")}
      {edge(corner(1, -1, 1), corner(1, -1, -1), "f2")}
      <polyline points={pts(...front)} fill="none" stroke={sec()} strokeWidth={1.15} strokeLinecap="round" />
      <circle {...spot(bead)} r={r2(orbit.bead * S)} fill={sec()} />
      <circle {...spot(bead)} r={r2(orbit.bead * S * 0.4)} fill={hi(0.85)} />
    </>
  );
}

const ART: Record<SectionKey, () => ReactNode> = {
  anticipation: RadarArt,
  capacite: CampArt,
  operations: MosaicArt,
  simulation: SandboxArt,
};

/** Le dessin d'une section, à la taille de son conteneur. */
export function EmblemArt({ section }: { section: SectionKey }) {
  const Art = ART[section];
  return (
    <svg viewBox="0 0 100 100" className="block h-full w-full">
      <Pedestal />
      <Art />
    </svg>
  );
}
