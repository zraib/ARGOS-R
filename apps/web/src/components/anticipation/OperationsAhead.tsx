"use client";

// ============================================================================
// IRIS — « Ce qui vient » : les opérations en cours face à la semaine (ADR 0086)
//
// Trois questions, dans l'ordre où la conduite se les pose : quelle opération
// va être rattrapée par un aléa, et quel jour ? que manque-t-il dans ces
// régions-là ? à ce rythme, quelle capacité sera pleine demain ? Les niveaux
// sont ceux de la vigilance, les rythmes ceux qui ont été relevés.
// ============================================================================

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useProjections } from "@/components/anticipation/AheadPanel";
import { GapsPanel } from "@/components/anticipation/GapsPanel";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { ProjectionPanel } from "@/components/anticipation/ProjectionPanel";
import { WatchGate } from "@/components/anticipation/WatchGate";
import { operationsAhead, threatened, worstOf, worstOn, type OperationAhead } from "@/lib/anticipation/ahead";
import { dayDate, type WatchView } from "@/lib/anticipation/vigilance";
import type { Incident } from "@/lib/types";

/** Opérations montrées dans la matrice : au-delà, celles sans rien d'annoncé sont comptées, pas listées. */
const SHOWN = 12;

export function OperationsAhead({ operations }: { operations: readonly Incident[] }) {
  return <WatchGate>{(watch) => <Ahead watch={watch} operations={operations} />}</WatchGate>;
}

function Ahead({ watch, operations }: { watch: WatchView; operations: readonly Incident[] }) {
  const list = useMemo(() => operationsAhead(operations, watch), [operations, watch]);
  const projections = useProjections();
  const regions = new Set(list.map((x) => x.ahead.region));
  return (
    <DashGrid>
      <OperationsMatrix list={list} watch={watch} />
      <GapsPanel gaps={watch.gaps.filter((g) => regions.has(g.region))} regions={watch.regions.filter((r) => regions.has(r.region))} today={watch.days[0]} className={SPAN.third} />
      <ProjectionPanel view={projections.data} />
    </DashGrid>
  );
}

function OperationsMatrix({ list, watch }: { list: OperationAhead<Incident>[]; watch: WatchView }) {
  const v = useModules().veille;
  const o = v.ops;
  const w = useVigilance();
  const f = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const hot = threatened(list);
  const raised = list.filter((x) => x.ahead.hazards.length > 0 || x.ahead.level === null);
  const shown = (raised.length > 0 ? raised : list).slice(0, SHOWN);
  const top = hot[0];
  const worst = top && worstOf(top.ahead);

  const cellOf = (x: OperationAhead<Incident>, day: number): HeatCell => {
    const words = { op: x.op.titre, day: w.dayLong(watch.days[day], watch.days[0]) };
    const at = worstOn(x.ahead, day);
    if (at) return { text: w.hazard(at.hazard), signal: LEVEL_SIGNAL[at.level], title: tpl(o.cell, { ...words, hazard: w.low(w.hazard(at.hazard)), level: w.low(w.level(at.level)) }) };
    return x.ahead.days[day] == null ? { text: "–", title: tpl(o.cell_unknown, words) } : { text: "·", title: tpl(o.cell_calm, words) };
  };

  return (
    <DashPanel
      title={o.title}
      className={SPAN.wide}
      empty={list.length === 0 && o.none}
      insight={
        top && worst
          ? tpl(o.insight, { n: f.n(hot.length), t: f.n(list.length), op: top.op.titre, hazard: w.low(w.hazard(worst.hazard)), level: w.low(w.level(worst.level)), day: w.dayLong(watch.days[worst.from], watch.days[0]) })
          : w.calm(o.calm, watch.regions)
      }
    >
      <div className="flex flex-col gap-2">
        <HeatMatrix
          caption={o.title}
          corner={o.operation}
          columns={watch.days.map((d, i) => ({ key: d, label: w.day(d, i), title: f.weekdayLong(dayDate(d)) }))}
          rows={shown.map((x) => ({ key: x.op.id, label: x.op.titre, sub: `${x.op.id} \u00b7 ${x.ahead.province}`, cells: watch.days.map((_, i) => cellOf(x, i)) }))}
          onRow={shown.every((x) => opens(incidentHref(x.op.id))) ? (id) => router.push(incidentHref(id)) : undefined}
          rowAction={(name) => tpl(o.open, { name })}
        />
        {list.length > shown.length && <p className="text-[11px] leading-snug text-fg-3">{tpl(raised.length > SHOWN ? o.others : o.quiet, { n: f.n(list.length - shown.length) })}</p>}
      </div>
    </DashPanel>
  );
}
