"use client";

import { useArgos, useModules } from "@/lib/store";
import { localeOf, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { FAMILIES, SLOTS, byFamily, lastYearAhead, monthDate, offHours, type Family, type Review } from "@/lib/retex";

const FILL: Record<Family, string> = { water: "bg-serie-1", fire: "bg-serie-2", cold: "bg-serie-4", accident: "bg-serie-3", other: "bg-fg-3" };

/** Quand : mois par mois, avec ce que l'an dernier a apporté à la même saison ; puis les jours et les heures de l'alerte. */
export function When({ review }: { review: Review }) {
  const a = useModules().anticipation.review;
  const lang = useArgos((s) => s.lang);
  const v = useVigilance();
  const { n, pct, month, monthLong } = useFormat();

  const ahead = lastYearAhead(review.months);
  const [now, next] = ahead.months.map((m) => monthLong(monthDate(m)));
  const max = Math.max(1, ...review.hours.map((h) => h.operations));
  const off = offHours(review.hours);
  // Le 4 janvier 2027 est un lundi.
  const days = Array.from({ length: 7 }, (_, i) => new Date(2027, 0, 4 + i).toLocaleDateString(localeOf(lang), { weekday: "long" }));

  return (
    <>
      <DashPanel
        title={a.months.title}
        className={SPAN.large}
        empty={review.operations === 0 && a.none}
        insight={ahead.family ? tpl(a.months.ahead, { now, next, n: n(ahead.operations), family: v.low(a.family[ahead.family]) }) : tpl(a.months.quiet, { now, next })}
        table={{
          headers: [a.months.month, ...FAMILIES.map((f) => a.family[f])],
          rows: [...review.months].reverse().map((m) => ({ key: m.month, cells: [monthLong(monthDate(m.month)), ...FAMILIES.map((f) => n(byFamily(m.types)[f]))] })),
        }}
      >
        <ColumnChart
          label={a.months.title}
          parts={FAMILIES.map((f) => ({ key: f, label: a.family[f], fill: FILL[f] }))}
          columns={review.months.map((m) => ({ key: m.month, label: month(monthDate(m.month)), title: monthLong(monthDate(m.month)), values: byFamily(m.types) }))}
        />
      </DashPanel>
      <DashPanel title={a.hours.title} className={SPAN.small} empty={off === null && a.none} insight={off !== null && tpl(a.hours.insight, { p: pct(off) })}>
        <HeatMatrix
          caption={a.hours.title}
          corner={a.hours.day}
          columns={SLOTS.map((s) => ({ key: String(s), label: a.hours.slots[s] }))}
          rows={days.map((label, day) => ({
            key: String(day),
            label,
            cells: SLOTS.map((slot) => {
              const count = review.hours.find((h) => h.day === day && h.slot === slot)?.operations ?? 0;
              return count === 0 ? null : { text: n(count), level: count / max, title: tpl(a.hours.cell, { day: label, slot: a.hours.slots[slot], n: n(count) }) };
            }),
          }))}
        />
      </DashPanel>
    </>
  );
}
