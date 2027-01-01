"use client";

// ============================================================================
// IRIS — Sismologie : ce qui a tremblé, ce que cela a touché (ADR 0083)
//
// Maroc et abords : trente jours dans le temps et sur la carte ; un clic ouvre
// un séisme et ses effets. Monde : la liste du CSEM, pour l'aide internationale
// et le risque de tsunami. La source est la même que celle de la carte
// opérationnelle et de l'alerte sismique.
// ============================================================================

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { FLUX } from "@/lib/i18n/flux";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { LivePill, SourceNote, ToggleChip } from "@/components/flux/FluxUI";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { BulletRows } from "@/components/charts/BulletRows";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { EpicentreMap } from "@/components/charts/EpicentreMap";
import { SERIE_VIGILANCE } from "@/components/charts/palette";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useView } from "@/components/dashboards/useView";
import { useQuakePoints } from "@/components/anticipation/quakes";
import { QuakeSheet } from "@/components/anticipation/QuakeSheet";
import { QuakesPanel, useNationalQuakes } from "@/components/anticipation/QuakesPanel";
import { useWatchReading } from "@/components/anticipation/useWatch";
import { WorldQuakes } from "@/components/anticipation/WorldQuakes";
import { QUAKE_CLASSES, leadQuake, perDay, perRegion, weekPace } from "@/lib/anticipation/quakes";
import type { QuakeImpactView, QuakeRow, QuakesView } from "@/lib/anticipation/vigilance";
import type { SeismicEvent } from "@/lib/types";

const CLASS_FILL = { minor: "bg-sec/40", light: "bg-sec", strong: "bg-vigi-3" } as const;

/** Un séisme du suivi, dans la forme que la carte opérationnelle centre. */
const asEvent = (q: QuakeRow): SeismicEvent => ({
  id: q.id, time: q.time, mag: q.mag, magType: "", depth: q.depth, region: q.place, lat: q.ll[1], lon: q.ll[0], ll: [q.ll[0], q.ll[1]], evtype: "ke", agency: "EMSC", lastUpdate: q.time, sourceId: "",
});

export function SeismicDashboard() {
  const s = useModules().veille.seismo;
  const a = useModules().anticipation.seis;
  const f = FLUX[useArgos((st) => st.lang)];
  const [scope, go] = useView(["maroc", "monde"] as const, "maroc");
  const quakesOn = useArgos((st) => st.quakesOn);
  const setQuakesOn = useArgos((st) => st.setQuakesOn);
  const feed = useArgos((st) => st.quakesFeed);
  const national = useNationalQuakes();
  const down = scope === "monde" ? feed === "down" : national.data?.feed.ok === false;

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={s.scope} value={scope} onChange={(x) => go(x, { seisme: null })} options={[{ value: "maroc", label: s.scope_ma }, { value: "monde", label: s.scope_world }]} />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {down ? <Pill tone="amber" label={a.down_title} /> : <LivePill label={f.seis_live} />}
          <ToggleChip on={quakesOn} onClick={() => setQuakesOn(!quakesOn)} label={f.seis_layer} />
        </div>
      </div>
      {scope === "monde" ? <WorldQuakes /> : <National view={national.data} />}
      <SourceNote>{f.seis_source}</SourceNote>
    </div>
  );
}

function National({ view }: { view: QuakesView | null }) {
  const v = useModules().veille;
  const s = v.seismo;
  const { n } = useFormat();
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const focusQuake = useArgos((st) => st.focusQuake);
  const asked = useSearchParams().get("seisme");
  const quakes = useMemo(() => view?.quakes ?? [], [view]);
  const points = useQuakePoints(quakes);
  const lead = asked ? (quakes.find((q) => q.id === asked) ?? null) : leadQuake(quakes);
  const impact = useWatchReading<QuakeImpactView>(lead?.id ?? "", (id) => (id ? api.getQuakeImpact(id) : Promise.reject(new Error("aucun séisme ouvert"))));
  const nearest = quakes.length > 0 ? quakes.reduce((a, b) => (b.km < a.km ? b : a)) : null;
  const open = (id: string) => {
    window.history.replaceState(null, "", `${window.location.pathname}?seisme=${encodeURIComponent(id)}`);
  };
  const ll = new Map(quakes.map((q) => [q.id, q.ll]));
  const reach = impact.data?.quake.id === lead?.id ? impact.data?.reach : undefined;
  const places = perRegion(quakes);

  return (
    <DashGrid>
      <QuakesPanel view={view} selected={lead?.id} onOpen={open} className={SPAN.large} height={320} />
      <DashPanel
        title={s.map_title}
        className={SPAN.small}
        empty={!view ? v.loading : quakes.length === 0 && (view.feed.ok ? v.quakes.none : v.quakes.down)}
        insight={nearest && tpl(s.map_insight, { n: n(quakes.length), km: n(nearest.km), province: nearest.province })}
      >
        <EpicentreMap
          label={s.map_label}
          points={points.map((p) => ({ ...p, ll: ll.get(p.id)! }))}
          selected={lead && { id: lead.id, ll: lead.ll, rings: [
            { km: reach?.felt ?? 0, color: SERIE_VIGILANCE[2], label: s.map_felt },
            { km: reach?.damage ?? 0, color: SERIE_VIGILANCE[3], label: s.map_damage },
          ] }}
          onOpen={open}
        />
      </DashPanel>

      {asked && view && !lead ? (
        <p role="status" className={`carte p-4 text-[13px] text-fg-2 ${SPAN.full}`}>{tpl(s.unknown, { n: n(view.windowDays) })}</p>
      ) : impact.data ? (
        <QuakeSheet view={impact.data} onMap={mapOpen ? () => { focusQuake(asEvent(impact.data!.quake)); router.push(HREF.map); } : undefined} />
      ) : lead ? (
        <p role="status" className={`py-8 text-center text-sm text-fg-3 ${SPAN.full}`}>{impact.status === "error" ? s.sheet_error : v.loading}</p>
      ) : null}

      {view && quakes.length > 0 && (
        <>
          <RatePanel view={view} />
          <DashPanel title={s.where_title} className={SPAN.third} insight={places[0] && tpl(s.where_insight, { region: places[0].region, n: n(places[0].n), t: n(quakes.length) })}>
            <BulletRows
              label={s.where_title}
              rows={places.map((p) => ({ key: p.region, label: p.region, sub: tpl(s.where_top, { m: n(p.top, { minimumFractionDigits: 1 }) }), pct: (100 * p.n) / places[0].n, signal: "info", value: n(p.n) }))}
            />
          </DashPanel>
        </>
      )}
    </DashGrid>
  );
}

/** Combien par jour, et si la semaine sort de l'ordinaire. */
function RatePanel({ view }: { view: QuakesView }) {
  const v = useModules().veille;
  const s = v.seismo;
  const { n, dayShort } = useFormat();
  const at = Date.parse(view.at);
  const days = perDay(view.quakes, at, view.windowDays);
  const pace = weekPace(view.quakes, at, view.windowDays);
  return (
    <DashPanel
      title={s.rate_title}
      className={SPAN.wide}
      insight={tpl(pace.swarm ? s.rate_up : s.rate_insight, { n: n(pace.week), a: n(pace.average, { maximumFractionDigits: 1 }) })}
      table={{ headers: [v.day_choice, ...QUAKE_CLASSES.map((c) => s.class[c])], rows: days.map((d) => ({ key: `${d.end}`, cells: [dayShort(d.end), ...QUAKE_CLASSES.map((c) => n(d.counts[c]))] })) }}
    >
      <ColumnChart
        label={s.rate_title}
        parts={QUAKE_CLASSES.map((c) => ({ key: c, label: s.class[c], fill: CLASS_FILL[c] }))}
        columns={days.map((d, i) => ({ key: `${d.end}`, label: (days.length - 1 - i) % 5 === 0 ? dayShort(d.end) : "", title: dayShort(d.end), values: d.counts }))}
        height={220}
      />
    </DashPanel>
  );
}
