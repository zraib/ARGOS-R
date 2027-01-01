// Ce que la Veille et Sismologie partagent pour montrer un séisme.

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE, SERIE_VIGILANCE } from "@/components/charts/palette";
import type { ScatterPoint } from "@/components/charts/TimeScatter";
import type { Level, QuakeRow, WatchView } from "@/lib/anticipation/vigilance";

type Steps = WatchView["thresholds"]["intensity"];
/**
 * Les seuils d'intensité de la station, tant que le tableau n'est pas lu. Une
 * intensité se lit en degrés entiers : le degré IV commence à 3,5, le degré VI
 * à 5,5, le degré VIII à 7,5 (ADR 0104).
 */
export const INTENSITY: Steps = { yellow: 3.5, orange: 5.5, red: 7.5 };

/** Le niveau d'une intensité : largement ressenti (degré IV), premiers dégâts (VI), dégâts lourds (VIII). */
export function intensityLevel(intensity: number, steps: Steps = INTENSITY): Level {
  return intensity >= steps.red ? 4 : intensity >= steps.orange ? 3 : intensity >= steps.yellow ? 2 : 1;
}

/** Les séismes en points d'un nuage : la taille et la couleur disent l'effet au chef-lieu le plus proche. */
export function useQuakePoints(quakes: readonly QuakeRow[]): ScatterPoint[] {
  const q = useModules().veille.quakes;
  const { n, dayTime } = useFormat();
  return useMemo(
    () =>
      quakes.map((e) => {
        const level = intensityLevel(e.intensity);
        return {
          id: e.id,
          t: Date.parse(e.time),
          v: e.mag,
          r: 3 + Math.max(0, e.intensity - 1) * 1.6,
          color: level === 1 ? SERIE.section : SERIE_VIGILANCE[level],
          label: e.place,
          facts: [
            { label: q.time, value: dayTime(e.time) },
            { label: q.magnitude, value: n(e.mag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) },
            { label: q.depth, value: tpl(q.km, { n: n(Math.round(e.depth)) }) },
            { label: q.near, value: e.province },
            { label: q.intensity, value: n(e.intensity, { maximumFractionDigits: 1 }) },
          ],
        };
      }),
    [quakes, q, n, dayTime],
  );
}
