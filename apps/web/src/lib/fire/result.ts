// ============================================================================
// IRIS — un feu calculé, tel qu'on le lit et tel qu'on l'enregistre (ADR 0102)
//
// Ce que le panneau résume d'un calcul (la surface, le tour du feu, ce qui
// brûle hors de portée des moyens au sol) et ce que le registre des scénarios
// en garde (ADR 0100) : des chiffres nommés avec leur unité, le contour de la
// zone brûlée, et les entités atteintes avec leur heure et la flamme qui les
// atteint. Ni victimes ni population exposée, que ce modèle ne sait pas dire.
// Pur.
// ============================================================================

import type { ScenarioResultBody } from "@/lib/api-client";
import { pixelLngLat } from "@/lib/flood/grid";
import { fuelOf } from "@/lib/fire/fuels";
import type { FireRun } from "@/lib/fire/run";
import type { FireSetup } from "@/lib/fire/spread";
import { distKmExact } from "@/lib/geo";
import { PARAMS_OF, type ScenarioParams } from "@/lib/scenarios";
import { outline, ringLngLat, simplifyRing } from "@/lib/sim/contour";
import type { SpreadPoiKind } from "@/lib/sim/spread";

/** Le contour gardé sur la fiche tient en autant de points. */
const RING_POINTS = 160;
/** La fiche garde au plus autant d'entités atteintes : les premières dans le temps. */
const REACHED_MAX = 60;

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;

export interface FireSummary {
  /** Surface brûlée à l'horizon (km²), et son tour (km). */
  areaKm2: number;
  perimeterKm: number;
  /** Surface brûlée par des flammes que les moyens au sol ne tiennent pas de face (km²). */
  beyondKm2: number;
  /** Surface par classe de flamme (km²), de la plus basse à la plus haute. */
  byClass: [number, number, number, number];
  /** Le point le plus loin que le front atteint depuis l'allumage (km). */
  reachKm: number;
}

/** Ce qu'un calcul fini donne, à son horizon. */
export function summarise(run: FireRun): FireSummary {
  const last = run.frames[run.frames.length - 1];
  const { arrival, horizonMin } = run.spread;
  const { x0, y0, x1, y1 } = run.box;
  // Le plus loin : cherché sur la grille, où les cellules sont carrées, puis mesuré une fois sur la carte.
  let far = -1;
  let fx = run.seed.px;
  let fy = run.seed.py;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (arrival[y * run.grid.width + x] > horizonMin) continue;
      const d2 = (x - run.seed.px) ** 2 + (y - run.seed.py) ** 2;
      if (d2 > far) {
        far = d2;
        fx = x;
        fy = y;
      }
    }
  }
  const reachKm = far > 0 ? distKmExact(run.origin, pixelLngLat(run.grid, fx, fy)) : 0;
  return { areaKm2: last.area, perimeterKm: last.perimeterKm, beyondKm2: last.beyondKm2, byClass: run.areaByClass(), reachKm };
}

/** Le contour de la zone brûlée à l'horizon, posé sur la carte ; `null` si rien n'a brûlé. */
export function burntRing(run: FireRun): [number, number][] | null {
  const { arrival, horizonMin } = run.spread;
  const w = run.grid.width;
  const ring = outline((x, y) => arrival[y * w + x] <= horizonMin, run.box, run.seed.px, run.seed.py);
  return ring ? ringLngLat(run.grid, simplifyRing(ring, RING_POINTS)) : null;
}

const KIND: Record<SpreadPoiKind, "hospital" | "unit" | "shelter" | "city"> = { hospital: "hospital", unit: "unit", shelter: "shelter", city: "city" };

/** Ce que le registre garde d'un calcul. */
export function resultOf(run: FireRun): ScenarioResultBody {
  const sum = summarise(run);
  const b = run.spread.behaviour;
  const ring = burntRing(run);
  return {
    model: "rothermel",
    figures: [
      { key: "burnt_km2", value: round2(sum.areaKm2), unit: "km2" },
      { key: "perimeter_km", value: round1(sum.perimeterKm), unit: "km" },
      { key: "front_reach_km", value: round1(sum.reachKm), unit: "km" },
      { key: "spread_kmh", value: round2((b.head * 60) / 1000), unit: "kmh" },
      { key: "flame_length", value: round1(b.flameM), unit: "m" },
      { key: "beyond_reach_km2", value: round2(sum.beyondKm2), unit: "km2" },
    ],
    reached: [...run.impacts]
      .sort((a, c) => a.reachedAt - c.reachedAt)
      .slice(0, REACHED_MAX)
      .map((i) => ({ kind: KIND[i.kind], id: i.id, name: i.nom, minutes: Math.round(i.reachedAt / 60), value: i.value, unit: "m" as const })),
    zones: ring ? [{ key: "burnt", ring, km2: round2(sum.areaKm2) }] : [],
    exposed: null,
  };
}

/** Les bornes d'un réglage : celles du registre des scénarios, pour que tout calcul libre puisse devenir une fiche. */
export function boundsOf(key: keyof FireSetup): { min: number; max: number; step: number } {
  const p = PARAMS_OF.fire.find((k) => k.key === key);
  return { min: p?.min ?? 0, max: p?.max ?? 100, step: p?.step ?? 1 };
}

/** Des réglages posés à la main : des nombres entiers, dans les bornes du registre. */
export function tidy(setup: FireSetup): FireSetup {
  const whole = (key: "windKmh" | "tempC" | "humidityPct" | "livePct" | "horizonH") => {
    const { min, max } = boundsOf(key);
    return Math.min(max, Math.max(min, Math.round(setup[key])));
  };
  return {
    fuel: setup.fuel,
    windKmh: whole("windKmh"),
    windFromDeg: ((Math.round(setup.windFromDeg) % 360) + 360) % 360,
    humidityPct: whole("humidityPct"),
    tempC: whole("tempC"),
    livePct: whole("livePct"),
    horizonH: whole("horizonH"),
  };
}

/**
 * Les réglages du simulateur que porte l'hypothèse d'un scénario ; ce qu'elle
 * ne dit pas garde la valeur courante. Ses nombres sont repris tels quels : le
 * calcul joue la fiche, pas un arrondi de la fiche.
 */
export function setupOf(params: ScenarioParams, current: FireSetup): FireSetup {
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  const horizon = boundsOf("horizonH");
  return {
    fuel: fuelOf(params.fuel) ?? current.fuel,
    windKmh: num(params.windKmh, current.windKmh),
    windFromDeg: num(params.windFromDeg, current.windFromDeg),
    humidityPct: num(params.humidityPct, current.humidityPct),
    tempC: num(params.tempC, current.tempC),
    livePct: num(params.livePct, current.livePct),
    horizonH: Math.min(horizon.max, Math.max(horizon.min, num(params.horizonH, current.horizonH))),
  };
}

/** L'hypothèse d'un scénario que décrivent ces réglages ; pour un calcul fait, ce sont les siens (`run.setup`), pas ceux de l'écran. */
export function paramsOf(p: FireSetup): ScenarioParams {
  return { fuel: p.fuel, windKmh: p.windKmh, windFromDeg: p.windFromDeg, tempC: p.tempC, humidityPct: p.humidityPct, livePct: p.livePct, horizonH: p.horizonH };
}

/** Cette fiche porte-t-elle l'hypothèse et le point que ce calcul a joués ? Sinon, son résultat ne lui appartient pas. */
export function playedFor(run: FireRun, sheet: { params: ScenarioParams; place: { ll: readonly number[] } }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  return JSON.stringify(setupOf(sheet.params, run.setup)) === JSON.stringify(run.setup) && near(sheet.place.ll[0], run.origin[0]) && near(sheet.place.ll[1], run.origin[1]);
}
