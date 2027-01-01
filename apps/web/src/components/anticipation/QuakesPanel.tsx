"use client";

import { useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { TimeScatter } from "@/components/charts/TimeScatter";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { useWatchReading } from "@/components/anticipation/useWatch";
import { intensityLevel, useQuakePoints } from "@/components/anticipation/quakes";
import type { QuakesView } from "@/lib/anticipation/vigilance";

const DAY = 86_400_000;

export const useNationalQuakes = () => useWatchReading<QuakesView>("quakes", () => api.getNationalQuakes());

/** Trente jours de séismes autour du Maroc ; un clic ouvre le séisme. */
export function QuakesPanel({ view, selected, onOpen, className, height }: { view: QuakesView | null; selected?: string | null; onOpen?: (id: string) => void; className?: string; height?: number }) {
  const v = useModules().veille;
  const q = v.quakes;
  const { n, weekdayLong, dayTime } = useFormat();
  const quakes = view?.quakes ?? [];
  const points = useQuakePoints(quakes);
  const one = (x: number) => n(x, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const top = quakes.length > 0 ? quakes.reduce((a, b) => (b.mag > a.mag ? b : a)) : null;
  const felt = quakes.filter((e) => intensityLevel(e.intensity) > 1).length;
  const words = top && { m: one(top.mag), place: top.place, day: weekdayLong(top.time), n: n(felt) };
  const to = view ? Date.parse(view.at) : 0;
  return (
    <DashPanel
      title={tpl(q.title, { n: n(view?.windowDays ?? 30) })}
      className={className}
      insight={words && tpl(felt > 0 ? q.insight_felt : q.insight, words)}
      empty={!view ? v.loading : quakes.length === 0 && (view.feed.ok ? q.none : q.down)}
      table={{
        headers: [q.near, q.time, q.magnitude, q.depth, q.intensity],
        rows: quakes.map((e) => ({ key: e.id, cells: [`${e.place} · ${e.province}`, dayTime(e.time), one(e.mag), tpl(q.km, { n: n(Math.round(e.depth)) }), n(e.intensity, { maximumFractionDigits: 1 })], onOpen: onOpen && (() => onOpen(e.id)) })),
      }}
    >
      <div className="flex flex-col gap-1.5">
        <TimeScatter
          label={tpl(q.title, { n: n(view?.windowDays ?? 30) })}
          from={to - (view?.windowDays ?? 30) * DAY}
          to={to}
          points={points}
          floor={2}
          top={Math.max(5, Math.ceil(top?.mag ?? 5))}
          format={(x) => n(x)}
          selected={selected}
          onOpen={onOpen}
          height={height}
        />
        <p className="text-[11px] leading-snug text-fg-3">{q.size}</p>
      </div>
    </DashPanel>
  );
}
