"use client";

// ============================================================================
// IRIS — panneau d'évolution, commun aux sept tableaux de bord
//
// Les relevés de la station (ADR 0037) sur 24 heures à 14 jours : l'écran dit
// quelles séries tracer et comment écrire leur constat, le panneau tient la
// durée, la lecture, les incidents de la période et le tableau.
// ============================================================================

import { useMemo, useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Segmented } from "@/components/ui/Segmented";
import { TrendChart, type TrendSeries, type TrendThreshold } from "@/components/charts/TrendChart";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { useCapacityHistory } from "@/components/dashboards/useCapacityHistory";
import { HISTORY_SPANS, incidentMarks, sample, timesOf, type HistorySpan, type Reading } from "@/lib/dashboards/history";

export function TrendPanel({
  title,
  insight,
  series,
  unit,
  thresholds,
  className,
  height,
}: {
  title: string;
  /** Le constat, écrit d'après les relevés lus. */
  insight?: ReactNode | ((readings: readonly Reading[]) => ReactNode);
  /** Les séries à tracer ; une série que le compte ne lit pas n'y est pas. */
  series: (readings: readonly Reading[]) => TrendSeries[];
  unit: "pct" | "count";
  thresholds?: readonly TrendThreshold[];
  className?: string;
  height?: number;
}) {
  const d = useModules().tableaux;
  const { n, pct, dayTime } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const [span, setSpan] = useState<HistorySpan>(168);
  const { data, status } = useCapacityHistory(span);
  const readings = useMemo(() => data?.readings ?? [], [data]);
  const times = useMemo(() => timesOf(readings), [readings]);
  const lines = useMemo(() => series(readings).filter((s) => s.values.some((v) => v !== null)), [series, readings]);
  const format = (v: number) => (unit === "pct" ? pct(Math.round(v)) : n(Math.round(v)));

  const empty = status === "error" && !data ? d.trend_error : !data ? d.loading : readings.length < 3 || lines.length === 0 ? tpl(d.trend_empty, { m: n(data.everyMinutes) }) : null;
  const lignes = useMemo(() => sample(readings.map((_, i) => i), 25).reverse(), [readings]);

  return (
    <DashPanel
      title={title}
      insight={typeof insight === "function" ? insight(readings) : insight}
      className={className}
      empty={empty}
      actions={
        <Segmented<`${HistorySpan}`>
          label={d.span}
          value={`${span}`}
          onChange={(v) => setSpan(Number(v) as HistorySpan)}
          options={HISTORY_SPANS.map((h) => ({ value: `${h}` as const, label: h <= 24 ? tpl(d.span_hours, { n: n(h) }) : tpl(d.span_days, { n: n(h / 24) }) }))}
        />
      }
      table={{
        headers: [d.time, ...lines.map((l) => l.label)],
        rows: lignes.map((i) => ({ key: String(times[i]), cells: [dayTime(times[i]), ...lines.map((l) => (l.values[i] === null ? "—" : format(l.values[i] as number)))] })),
      }}
    >
      <TrendChart
        label={title}
        times={times}
        series={lines}
        format={format}
        max={unit === "pct" ? 100 : undefined}
        thresholds={thresholds}
        marks={incidentMarks(incidents, times[0] ?? 0)}
        marksLabel={(k) => tpl(d.marks_many, { n: n(k) })}
        height={height}
      />
    </DashPanel>
  );
}
