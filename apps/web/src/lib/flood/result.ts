// ============================================================================
// IRIS — une crue calculée, telle qu'on la règle et telle qu'on l'enregistre (ADR 0103)
//
// Le passage entre l'hypothèse du simulateur et celle d'une fiche du registre
// des scénarios (ADR 0100), dans les deux sens, et ce que le registre garde
// d'un calcul : des chiffres nommés avec leur unité, le contour de la zone
// inondée, les lieux atteints avec leur heure et la plus haute lame qu'ils ont
// connue. Ni victimes ni population exposée, que ce modèle ne sait pas dire.
// Pur.
// ============================================================================

import type { ScenarioResultBody } from "@/lib/api-client";
import { HAZARD_CLASSES, type HazardClass } from "@/lib/flood/hazard";
import type { FloodSetup, FloodSummary, FloodView } from "@/lib/flood/run";
import { FLOOD_FIELDS, PARAMS_OF, floodSourceOf, type ParamField, type ScenarioParams } from "@/lib/scenarios";
import type { SpreadPoiKind } from "@/lib/sim/spread";

/** La fiche garde au plus autant de lieux atteints : les premiers dans le temps. */
const REACHED_MAX = 60;
/** À partir de cette classe, le bâti lui-même est menacé (H5 : dommages de structure ; H6 : ruine). */
export const BUILDINGS_FROM: HazardClass = 5;

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Ce que le simulateur propose à l'ouverture : une crue de rivière de six heures. Les autres grandeurs attendent qu'on change de source. */
export const FLOOD_DEFAULTS: FloodSetup = {
  source: "river",
  peakQ: FLOOD_FIELDS.river[0].preset,
  durationH: FLOOD_FIELDS.river[1].preset,
  volumeHm3: FLOOD_FIELDS.dam[0].preset,
  damHeightM: FLOOD_FIELDS.dam[1].preset,
  horizonH: 6,
};

/** Un réglage du simulateur et le champ du registre qui le porte : mêmes bornes, pour que tout calcul libre puisse devenir une fiche. */
const FIELD: Readonly<Record<Exclude<keyof FloodSetup, "source">, ParamField>> = {
  peakQ: FLOOD_FIELDS.river[0],
  durationH: FLOOD_FIELDS.river[1],
  volumeHm3: FLOOD_FIELDS.dam[0],
  damHeightM: FLOOD_FIELDS.dam[1],
  horizonH: PARAMS_OF.flood[0],
};

export function boundsOf(key: Exclude<keyof FloodSetup, "source">): { min: number; max: number; step: number } {
  const { min, max, step } = FIELD[key];
  return { min, max, step };
}

/** Ce qui décrit l'eau de cette source, dans l'ordre du panneau : les seuls réglages qui comptent pour elle. */
export const SETUP_KEYS: Readonly<Record<FloodSetup["source"], readonly Exclude<keyof FloodSetup, "source">[]>> = {
  river: ["peakQ", "durationH"],
  lake: ["volumeHm3", "durationH"],
  dam: ["volumeHm3", "damHeightM"],
};

/** Des réglages posés à la main : dans les bornes du registre, au pas de chaque grandeur. */
export function tidy(setup: FloodSetup): FloodSetup {
  const fit = (key: Exclude<keyof FloodSetup, "source">) => {
    const { min, max, step } = FIELD[key];
    const v = Number.isFinite(setup[key]) ? setup[key] : min;
    const snapped = step < 1 ? round1(v) : Math.round(v);
    return Math.min(max, Math.max(min, snapped));
  };
  return { source: setup.source, peakQ: fit("peakQ"), durationH: fit("durationH"), volumeHm3: fit("volumeHm3"), damHeightM: fit("damHeightM"), horizonH: fit("horizonH") };
}

/**
 * Ce qui fait l'hypothèse : la source, ce qui décrit son eau, la durée jouée.
 * Un réglage qui ne va pas avec la source (la hauteur d'un barrage, pour une
 * crue de rivière) n'en fait pas partie : le changer ne périme rien.
 */
export function hypothesisKey(setup: FloodSetup): string {
  return JSON.stringify([setup.source, ...SETUP_KEYS[setup.source].map((k) => setup[k]), setup.horizonH]);
}

/**
 * Les réglages du simulateur que porte l'hypothèse d'un scénario ; ce qu'elle
 * ne dit pas garde la valeur courante. Ses nombres sont repris tels quels : le
 * calcul joue la fiche, pas un arrondi de la fiche.
 */
export function setupOf(params: ScenarioParams, current: FloodSetup): FloodSetup {
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  const horizon = boundsOf("horizonH");
  return {
    source: floodSourceOf(params),
    peakQ: num(params.flow, current.peakQ),
    durationH: num(params.durationH, current.durationH),
    volumeHm3: num(params.volumeHm3, current.volumeHm3),
    damHeightM: num(params.damHeightM, current.damHeightM),
    horizonH: Math.min(horizon.max, Math.max(horizon.min, num(params.horizonH, current.horizonH))),
  };
}

/** L'hypothèse d'un scénario que décrivent ces réglages : ce que la source demande, et rien d'autre. Pour un calcul fait, ce sont les siens (`run.setup`), pas ceux de l'écran. */
export function paramsOf(p: FloodSetup): ScenarioParams {
  if (p.source === "river") return { source: "river", flow: p.peakQ, durationH: p.durationH, horizonH: p.horizonH };
  if (p.source === "lake") return { source: "lake", volumeHm3: p.volumeHm3, durationH: p.durationH, horizonH: p.horizonH };
  return { source: "dam", volumeHm3: p.volumeHm3, damHeightM: p.damHeightM, horizonH: p.horizonH };
}

/** Cette fiche porte-t-elle l'hypothèse et le point que ce calcul a joués ? Sinon, son résultat ne lui appartient pas. */
export function playedFor(run: Pick<FloodView, "setup" | "origin">, sheet: { params: ScenarioParams; place: { ll: readonly number[] } }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  return hypothesisKey(setupOf(sheet.params, run.setup)) === hypothesisKey(run.setup) && near(sheet.place.ll[0], run.origin[0]) && near(sheet.place.ll[1], run.origin[1]);
}

/** La surface où le bâti lui-même est menacé (km²). */
export function buildingsKm2(sum: FloodSummary): number {
  return HAZARD_CLASSES.filter((c) => c >= BUILDINGS_FROM).reduce((a, c) => a + sum.byClass[c - 1], 0);
}

const KIND: Record<SpreadPoiKind, "hospital" | "unit" | "shelter" | "city"> = { hospital: "hospital", unit: "unit", shelter: "shelter", city: "city" };

/** Ce que le registre garde d'un calcul fini ; d'un calcul qui court encore, rien : son bilan n'est pas posé. */
export function resultOf(run: Pick<FloodView, "summary">): ScenarioResultBody {
  const sum = run.summary;
  if (!sum) return { model: "inertial", figures: [], reached: [], zones: [], exposed: null };
  const hm3 = (m3: number) => round2(m3 / 1e6);
  const first = sum.reached[0];
  return {
    model: "inertial",
    figures: [
      { key: "flooded_km2", value: round2(sum.floodedKm2), unit: "km2" },
      { key: "unsafe_km2", value: round2(sum.unsafeKm2), unit: "km2" },
      { key: "buildings_km2", value: round2(buildingsKm2(sum)), unit: "km2" },
      { key: "max_depth", value: round1(sum.maxDepth), unit: "m" },
      { key: "peak_flow", value: Math.round(sum.peakQ), unit: "m3s" },
      { key: "volume_in", value: hm3(sum.volumeIn), unit: "hm3" },
      // Ce qui n'est pas resté à terre : dit seulement quand il y en a.
      ...(hm3(sum.volumeSea) > 0 ? [{ key: "volume_sea", value: hm3(sum.volumeSea), unit: "hm3" as const }] : []),
      ...(hm3(sum.volumeEdge) > 0 ? [{ key: "volume_lost", value: hm3(sum.volumeEdge), unit: "hm3" as const }] : []),
      ...(first ? [{ key: "first_reach", value: Math.round(first.minutes), unit: "min" as const }] : []),
    ],
    reached: sum.reached.slice(0, REACHED_MAX).map((r) => ({ kind: KIND[r.kind], id: r.id, name: r.name, minutes: Math.round(r.minutes), value: round1(r.depth), unit: "m" as const })),
    zones: sum.ring ? [{ key: "flooded", ring: sum.ring, km2: round2(sum.floodedKm2) }] : [],
    exposed: null,
  };
}
