"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { Segmented } from "@/components/ui/Segmented";
import { TimeScatter, type ScatterPoint } from "@/components/charts/TimeScatter";
import { SERIE, SERIE_VIGILANCE } from "@/components/charts/palette";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";

const MINMAGS = [2.5, 4, 5, 6] as const;
/** Lignes affichées d'abord, puis ajoutées à chaque « Afficher la suite ». */
const PAGE = 20;

/** Les séismes du monde, pour l'aide internationale et le risque de tsunami : dans le temps, puis en liste. */
export function WorldQuakes() {
  const v = useModules().veille;
  const s = v.seismo;
  const a = useModules().anticipation.seis;
  const q = v.quakes;
  const { n, weekdayLong, dayTime } = useFormat();
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const quakes = useArgos((st) => st.quakes);
  const feed = useArgos((st) => st.quakesFeed);
  const min = useArgos((st) => st.quakesMinMag);
  const region = useArgos((st) => st.quakesRegion);
  const setFilter = useArgos((st) => st.setQuakesFilter);
  const loadQuakes = useArgos((st) => st.loadQuakes);
  const focusQuake = useArgos((st) => st.focusQuake);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    if (region !== "world") setFilter(min, "world");
    setShown(PAGE);
    void loadQuakes();
  }, [region, min, setFilter, loadQuakes]);

  const one = (x: number) => n(x, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const top = quakes.length > 0 ? quakes.reduce((x, y) => (y.mag > x.mag ? y : x)) : null;
  const oldest = quakes[quakes.length - 1];
  const points = useMemo(
    () =>
      quakes.map((e): ScatterPoint => ({
        id: e.id,
        t: Date.parse(e.time),
        v: e.mag,
        r: 2.5 + Math.max(0, e.mag - 2.5) * 1.7,
        color: e.mag >= 7 ? SERIE_VIGILANCE[4] : e.mag >= 6 ? SERIE_VIGILANCE[3] : SERIE.section,
        label: e.region,
        facts: [{ label: q.time, value: dayTime(e.time) }, { label: q.magnitude, value: one(e.mag) }, { label: q.depth, value: tpl(q.km, { n: n(Math.round(Math.abs(e.depth))) }) }],
      })),
    // `one` ne dépend que de `n`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quakes, q, n, dayTime],
  );
  const see = (id: string) => {
    const e = quakes.find((x) => x.id === id);
    if (!e || !mapOpen) return;
    focusQuake(e);
    router.push(HREF.map);
  };
  const empty = quakes.length === 0 && (feed === "down" ? a.down : feed === "idle" ? v.loading : a.empty);

  return (
    <DashGrid>
      <DashPanel
        title={s.world_title}
        className={SPAN.full}
        insight={top && oldest && tpl(s.world_insight, { n: n(quakes.length), d: weekdayLong(oldest.time), m: one(top.mag), place: top.region })}
        empty={empty}
        actions={<Segmented label={a.minmag_label} value={`${min}`} onChange={(x) => setFilter(Number(x), "world")} options={MINMAGS.map((m) => ({ value: `${m}`, label: `M ≥ ${n(m)}` }))} />}
      >
        {top && oldest && (
          <div className="flex flex-col gap-4">
            <TimeScatter
              label={s.world_title}
              from={Date.parse(oldest.time)}
              to={Date.parse(quakes[0].time)}
              points={points}
              floor={Math.floor(Math.min(...quakes.map((e) => e.mag)))}
              top={Math.ceil(top.mag + 0.1)}
              format={(x) => n(x)}
              onOpen={mapOpen ? see : undefined}
              height={240}
            />
            <div className="-mx-1 overflow-x-auto px-1" role="region" aria-label={a.list_title} tabIndex={0}>
              <table className="w-full text-[13px]">
                <caption className="sr-only">{a.list_title}</caption>
                <thead>
                  <tr className="text-xs text-fg-3">
                    {[q.magnitude, v.region, q.depth, q.time, ...(mapOpen ? [""] : [])].map((h, i) => (
                      <th key={i} scope="col" className="border-b border-line px-1.5 py-1.5 text-start font-medium">{h || <span className="sr-only">{s.on_map}</span>}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {quakes.slice(0, shown).map((e) => (
                    <tr key={e.id} className="border-b border-line/60 last:border-b-0">
                      <td className="px-1.5 py-1.5 font-semibold tabular-nums text-fg">{one(e.mag)}</td>
                      <td className="px-1.5 py-1.5 text-fg"><bdi>{e.region}</bdi></td>
                      <td className="whitespace-nowrap px-1.5 py-1.5 tabular-nums text-fg-2">{tpl(q.km, { n: n(Math.round(Math.abs(e.depth))) })}</td>
                      <td className="whitespace-nowrap px-1.5 py-1.5 tabular-nums text-fg-2">{dayTime(e.time)}</td>
                      {mapOpen && (
                        <td className="px-1.5 py-1 text-end">
                          <button type="button" className="cible-tactile text-xs font-medium text-accent hover:underline" aria-label={`${s.on_map} : ${e.region}`} onClick={() => see(e.id)}>{s.on_map}</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {quakes.length > shown && (
              <button type="button" className="btn-discret self-center text-[13px] max-lg:min-h-[44px]" onClick={() => setShown((x) => x + PAGE)}>{tpl(a.more, { n: n(quakes.length - shown) })}</button>
            )}
            <p className="text-[11px] leading-snug text-fg-3">{s.world_note}</p>
          </div>
        )}
      </DashPanel>
    </DashGrid>
  );
}
