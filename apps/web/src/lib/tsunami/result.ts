// ============================================================================
// IRIS — un tsunami calculé, tel qu'on le lit et tel qu'on l'enregistre
//
// Ce que le panneau résume d'un calcul (la ville la plus exposée, la première
// atteinte, combien de villes à chaque niveau) et ce que le registre des
// scénarios en garde (ADR 0100) : des chiffres nommés, avec leur unité, et les
// villes atteintes avec leur heure et leur hauteur. Rien d'autre : ni
// victimes, ni population exposée, que ce modèle ne sait pas dire. Pur.
// ============================================================================

import type { ScenarioResultBody } from "@/lib/api-client";
import { distKmExact } from "@/lib/geo";
import type { ScenarioParams } from "@/lib/scenarios";
import type { CoastReading, TsunamiView } from "@/lib/tsunami/run";
import { KNOWN_FAULTS, MECHANISMS, TSUNAMI_DEFAULTS, momentMagnitude, type KnownFault, type TsunamiSetup } from "@/lib/tsunami/source";

/** Sous cette hauteur, la mer bouge sans menacer : la ville n'est pas « atteinte ». */
const FELT_M = 0.2;
/** Le lieu d'un scénario se lit sur la ville du littoral la plus proche, dans ce rayon (km). */
const NEAR_KM = 40;

const round1 = (v: number) => Math.round(v * 10) / 10;
const minutesOf = (s: number) => Math.round(s / 60);

/** Les villes que l'onde atteint dans la durée jouée, de la première à la dernière. */
export function townsReached(run: TsunamiView): CoastReading[] {
  return run.coast.filter((c) => c.arrivalS !== null && c.arrivalS <= run.horizonS).sort((a, b) => (a.arrivalS ?? 0) - (b.arrivalS ?? 0));
}

export interface TsunamiSummary {
  /** La ville où la mer monte le plus, parmi celles que l'onde atteint. */
  highest: CoastReading | null;
  /** La première ville où la mer monte d'au moins vingt centimètres. */
  first: CoastReading | null;
  watch: number;
  advisory: number;
}

export function summarise(run: TsunamiView): TsunamiSummary {
  const reached = townsReached(run);
  const felt = reached.filter((c) => c.heightM >= FELT_M);
  return {
    highest: reached.reduce<CoastReading | null>((best, c) => (c.heightM > (best?.heightM ?? 0) ? c : best), null),
    first: felt[0] ?? null,
    watch: reached.filter((c) => c.level === "watch").length,
    advisory: reached.filter((c) => c.level === "advisory").length,
  };
}

/** La ville du littoral devant le lieu d'un scénario ; `null` quand il en est loin. */
export function townNear(run: TsunamiView, ll: [number, number]): CoastReading | null {
  let best: CoastReading | null = null;
  let bestKm = NEAR_KM;
  for (const c of run.coast) {
    const km = distKmExact(c.ll, ll);
    if (c.cells.length > 0 && km <= bestKm) {
      best = c;
      bestKm = km;
    }
  }
  return best;
}

/**
 * Ce que le registre garde d'un calcul. `place` : le lieu du scénario ; quand
 * une ville du littoral est devant lui, son heure et sa hauteur viennent en
 * tête, car c'est la côte qu'on éprouve.
 */
export function resultOf(run: TsunamiView, place?: [number, number]): ScenarioResultBody {
  const sum = summarise(run);
  const here = place ? townNear(run, place) : null;
  const figures: ScenarioResultBody["figures"] = [];
  if (here && here.arrivalS !== null && here.arrivalS <= run.horizonS) {
    figures.push({ key: "arrival_here", value: minutesOf(here.arrivalS), unit: "min" }, { key: "height_here", value: round1(here.heightM), unit: "m" });
  }
  if (sum.first?.arrivalS != null) figures.push({ key: "first_arrival", value: minutesOf(sum.first.arrivalS), unit: "min" });
  figures.push(
    { key: "max_height", value: round1(sum.highest?.heightM ?? 0), unit: "m" },
    { key: "towns_watch", value: sum.watch, unit: "" },
    { key: "towns_advisory", value: sum.advisory, unit: "" },
    { key: "source_magnitude", value: round1(momentMagnitude(run.source)), unit: "" },
    { key: "seafloor_uplift", value: round1(run.uplift), unit: "m" },
  );
  return {
    model: "okada-swe",
    figures,
    reached: townsReached(run)
      .filter((c) => c.heightM >= FELT_M)
      .map((c) => ({ kind: "city" as const, id: c.id, name: c.name, minutes: minutesOf(c.arrivalS ?? 0), value: round1(c.heightM), unit: "m" as const })),
    zones: [],
    exposed: null,
  };
}

/** Les réglages du simulateur que porte l'hypothèse d'un scénario. */
export function setupOf(params: ScenarioParams): { setup: TsunamiSetup; epicentre: [number, number] | null } {
  const known = (KNOWN_FAULTS as readonly string[]).includes(String(params.fault));
  const mechanism = MECHANISMS.find((m) => m === params.mechanism) ?? TSUNAMI_DEFAULTS.mechanism;
  return {
    setup: {
      fault: known ? (params.fault as KnownFault) : "custom",
      magnitude: params.magnitude ?? TSUNAMI_DEFAULTS.magnitude,
      mechanism,
      strikeDeg: params.strikeDeg ?? TSUNAMI_DEFAULTS.strikeDeg,
      dipDeg: params.dipDeg ?? TSUNAMI_DEFAULTS.dipDeg,
      topKm: params.topKm ?? TSUNAMI_DEFAULTS.topKm,
      horizonH: params.horizonH ?? TSUNAMI_DEFAULTS.horizonH,
    },
    epicentre: !known && typeof params.srcLng === "number" && typeof params.srcLat === "number" ? [params.srcLng, params.srcLat] : null,
  };
}

/** L'hypothèse d'un scénario que décrivent ces réglages : une faille connue porte sa géométrie, un séisme libre se décrit en entier. */
export function paramsOf(setup: TsunamiSetup, epicentre: [number, number] | null): ScenarioParams {
  if (setup.fault !== "custom") return { fault: setup.fault, horizonH: setup.horizonH };
  return {
    fault: "custom",
    magnitude: setup.magnitude,
    mechanism: setup.mechanism,
    strikeDeg: setup.strikeDeg,
    dipDeg: setup.dipDeg,
    topKm: setup.topKm,
    ...(epicentre ? { srcLng: Math.round(epicentre[0] * 1e4) / 1e4, srcLat: Math.round(epicentre[1] * 1e4) / 1e4 } : {}),
    horizonH: setup.horizonH,
  };
}
