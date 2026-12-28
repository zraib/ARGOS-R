// ============================================================================
// IRIS — ce que les tableaux de bord partagent sans rien dessiner
// ============================================================================

import { useCallback, useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE } from "@/components/charts/palette";
import type { MapIncident } from "@/components/charts/SiteMap";
import type { TrendThreshold } from "@/components/charts/TrendChart";
import { FULL, TIGHT } from "@/lib/dashboards/synthese";
import type { Signal } from "@/components/console/signal";

/** Un état en couleur de tracé (SVG) : les mêmes teintes que `SIGNAL_FILL`. */
export const SIGNAL_STROKE: Record<Signal, string> = {
  ok: SERIE.nominal,
  info: SERIE.info,
  warn: SERIE.tendu,
  high: SERIE.tendu,
  crit: SERIE.critique,
  idle: SERIE.neutre,
};

/** Les incidents ouverts, à poser sur un croquis. */
export function useOpenIncidents(): MapIncident[] {
  const incidents = useArgos((s) => s.incidents);
  return useMemo(() => incidents.filter((i) => !i.archived && i.st !== "closed" && i.ll).map((i) => ({ id: i.id, label: i.titre, ll: i.ll })), [incidents]);
}

/** Les deux seuils d'occupation de la section, tracés sur une courbe. */
export function useLoadThresholds(): TrendThreshold[] {
  const e = useModules().capacite.etat;
  return useMemo(
    () => [
      { value: TIGHT, label: e.tendu, color: SERIE.tendu },
      { value: FULL, label: e.critique, color: SERIE.critique },
    ],
    [e],
  );
}

/** Un écart signé (« +4 pt », « −120 ») dans la langue de l'écran. */
export function useDelta(): (value: number, unit: "points" | "count") => string {
  const points = useModules().tableaux.points;
  const { n } = useFormat();
  return useCallback(
    (value, unit) => {
      const signed = n(Math.round(value), { signDisplay: "exceptZero" });
      return unit === "points" ? tpl(points, { v: signed }) : signed;
    },
    [points, n],
  );
}
