"use client";

import { useRouter } from "next/navigation";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { BulletRows } from "@/components/charts/BulletRows";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { forecastHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { RELIEF_MINUTES, type Review } from "@/lib/retex";
import { useReviewWords } from "./words";

/** Une région nettement plus lente que le pays : là, les moyens se placent d'avance. */
const SLOW_RATIO = 1.5;

/** Un seul long trajet ne fait pas une habitude : la phrase nomme d'abord ce qui est mesuré trois fois. */
const OFTEN = 3;

/** Où l'unité met le plus de temps à arriver, et ce qui dure assez pour demander une relève. */
export function Durations({ review }: { review: Review }) {
  const a = useModules().anticipation.review;
  const w = useReviewWords();
  const v = useVigilance();
  const { n } = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const { arrival, arrivalByRegion: regions, lastedByType: types } = review;
  const far = Math.max(1, ...regions.map((r) => r.median));
  const long = Math.max(RELIEF_MINUTES, ...types.map((t) => t.median));
  const slow = regions.find((r) => r.samples >= OFTEN) ?? regions[0];
  const lasting = types.filter((t) => t.median >= RELIEF_MINUTES);
  const often = lasting.filter((t) => t.samples >= OFTEN);
  const relief = often.length > 0 ? often : lasting;
  const base = (s: { samples: number; slow: number }) => [n(s.samples), w.lasts(s.slow)];

  return (
    <>
      <DashPanel
        title={a.arrival.title}
        className={SPAN.half}
        empty={!arrival && a.arrival.none}
        insight={arrival && slow && tpl(a.arrival.insight, { region: slow.region, t: w.lasts(slow.median), all: w.lasts(arrival.median) })}
        table={{ headers: [a.recurring.region, a.half, a.samples, a.slowest], rows: regions.map((r) => ({ key: r.region, cells: [r.region, w.lasts(r.median), ...base(r)] })) }}
      >
        <BulletRows
          label={a.arrival.title}
          marks={arrival ? [{ at: (100 * arrival.median) / far, label: tpl(a.arrival.mark, { t: w.lasts(arrival.median) }) }] : []}
          onOpen={opens(forecastHref("")) ? (region) => router.push(forecastHref(region)) : undefined}
          openLabel={(region) => tpl(a.arrival.open, { region })}
          rows={regions.map((r) => ({
            key: r.region,
            label: r.region,
            sub: tpl(a.arrival.sub, { n: n(r.samples) }),
            pct: (100 * r.median) / far,
            signal: arrival && r.median > SLOW_RATIO * arrival.median ? "warn" : "ok",
            value: w.lasts(r.median),
          }))}
        />
      </DashPanel>
      <DashPanel
        title={a.lasted.title}
        className={SPAN.half}
        empty={types.length === 0 && a.lasted.none}
        insight={relief.length > 0 ? tpl(a.lasted.relief, { list: relief.map((t) => v.low(w.type(t.type))).join(", ") }) : a.lasted.short}
        table={{ headers: [a.lasted.type, a.half, a.samples, a.slowest], rows: types.map((t) => ({ key: t.type, cells: [w.type(t.type), w.lasts(t.median), ...base(t)] })) }}
      >
        <BulletRows
          label={a.lasted.title}
          marks={[{ at: (100 * RELIEF_MINUTES) / long, label: a.lasted.mark }]}
          rows={types.map((t) => ({
            key: t.type,
            label: w.type(t.type),
            sub: tpl(a.lasted.sub, { n: n(t.samples) }),
            pct: (100 * t.median) / long,
            signal: t.median >= RELIEF_MINUTES ? "warn" : "ok",
            value: w.lasts(t.median),
          }))}
        />
      </DashPanel>
    </>
  );
}
