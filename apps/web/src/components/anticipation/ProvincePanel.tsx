"use client";

// ============================================================================
// IRIS — la prévision des provinces d'une région, devant les seuils
//
// Une mesure à la fois : la courbe d'une province dans les bandes de vigilance,
// à côté du tableau de toutes. Un clic sur une province la met en avant.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Segmented } from "@/components/ui/Segmented";
import { BandChart } from "@/components/charts/BandChart";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { FORECAST_MEASURES, bands, byMeasure, leadMeasure, stepLevel, type ForecastMeasure } from "@/lib/anticipation/forecast";
import type { RegionForecastView } from "@/lib/anticipation/vigilance";

export function ProvincePanel({ view }: { view: RegionForecastView }) {
  const d = useModules().veille.forecast.provinces;
  const v = useModules().veille;
  const w = useVigilance();
  const { n, pct } = useFormat();
  const [asked, setAsked] = useState<ForecastMeasure | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const measure = asked ?? leadMeasure(view);
  const steps = view.thresholds[measure];
  const rows = byMeasure(view.provinces, measure, steps);
  const main = rows.find((r) => r.province === picked) ?? rows[0];
  const num = (x: number) => n(x, { maximumFractionDigits: measure === "rain" || measure === "snow" ? 1 : 0 });
  const value = (x: number) => w.value({ measure, value: x })!;
  const long = view.days.map((x) => w.dayLong(x, view.days[0]));
  const worst = rows[0];
  const prob = (province: string, i: number) => view.provinces.find((p) => p.province === province)?.days[i]?.rainProb;

  return (
    <DashPanel
      title={d.title}
      className={SPAN.full}
      empty={rows.length === 0 && d.empty}
      insight={worst && tpl(d.insight, { province: worst.province, value: value(worst.peak), day: long[worst.day] })}
    >
      {main && (
        <div className="flex flex-col items-start gap-4">
          <Segmented<ForecastMeasure> label={d.choice} value={measure} onChange={setAsked} options={FORECAST_MEASURES.map((m) => ({ value: m, label: d.measure[m] }))} />
          <div className="grid w-full min-w-0 gap-x-6 gap-y-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="text-xs font-medium text-fg-2">{tpl(d.chart, { measure: d.measure[measure], province: main.province, unit: d.unit[measure] })}</h3>
              <BandChart
                label={tpl(d.chart, { measure: d.measure[measure], province: main.province, unit: d.unit[measure] })}
                days={view.days.map((x, i) => w.day(x, i))}
                titles={long}
                lines={rows.map((r) => ({ key: r.province, label: r.province, values: r.values, main: r === main }))}
                scale={bands(rows.flatMap((r) => r.values), steps, measure !== "tmin" && measure !== "tmax")}
                levels={w.level}
                format={num}
                falling={steps.falling}
                height={Math.max(260, 60 + rows.length * 32)}
              />
              {rows.length > 1 && <p className="text-[11px] leading-snug text-fg-3">{d.others}</p>}
            </div>
            <HeatMatrix
              caption={`${d.title}, ${d.measure[measure]}`}
              corner={v.province}
              columns={view.days.map((x, i) => ({ key: x, label: w.day(x, i), title: long[i] }))}
              rows={rows.map((r) => ({
                key: r.province,
                label: r.province,
                cells: r.values.map((x, i) => {
                  if (x === null) return { text: "–", title: `${r.province}, ${long[i]} : ${v.unknown}` };
                  const level = stepLevel(x, steps);
                  const chance = measure === "rain" ? prob(r.province, i) : undefined;
                  return {
                    text: num(x),
                    signal: level > 1 ? LEVEL_SIGNAL[level] : undefined,
                    title: `${tpl(d.cell, { province: r.province, day: long[i], value: value(x), level: w.low(w.level(level)) })}${chance === undefined || chance === null ? "" : `. ${tpl(d.prob, { p: pct(chance) })}`}`,
                  };
                }),
              }))}
              onRow={setPicked}
              rowAction={(name) => tpl(d.show, { name })}
            />
          </div>
        </div>
      )}
    </DashPanel>
  );
}
