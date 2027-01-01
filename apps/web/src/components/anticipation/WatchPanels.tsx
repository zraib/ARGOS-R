"use client";

// ============================================================================
// IRIS — les petits panneaux de la Veille : le calendrier de la vigilance, la
// couverture par les plans, ce qui a changé
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { HAZARD_ICONS } from "@/lib/icons";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FlowDiagram } from "@/components/charts/FlowDiagram";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_FILL, LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { coverLinks, exposure, type Cover, type HazardKind, type Level, type WatchChange, type WatchView } from "@/lib/anticipation/vigilance";

/** Combien de régions à chaque niveau, jour par jour. */
export function ExposurePanel({ view }: { view: WatchView }) {
  const v = useModules().veille;
  const w = useVigilance();
  const { n } = useFormat();
  const days = exposure(view);
  const high = (c: (typeof days)[number]) => c.counts[3] + c.counts[4];
  const worst = days.reduce((a, b) => (high(b) > high(a) ? b : a), days[0]);
  const shown = [2, 3, 4] as const;
  return (
    <DashPanel
      title={v.exposure.title}
      className={SPAN.third}
      empty={view.regions.every((r) => r.level === null) && v.unread_all}
      insight={worst && high(worst) > 0 ? tpl(v.exposure.insight, { day: w.dayLong(worst.day, view.days[0]), n: n(high(worst)) }) : w.calm(v.exposure.calm, view.regions)}
      table={{ headers: [v.day_choice, ...shown.map((l) => w.level(l))], rows: days.map((d, i) => ({ key: d.day, cells: [w.day(d.day, i), ...shown.map((l) => n(d.counts[l]))] })) }}
    >
      <ColumnChart
        label={v.exposure.title}
        parts={shown.map((l) => ({ key: `${l}`, label: w.level(l), fill: LEVEL_FILL[l] }))}
        columns={days.map((d, i) => ({ key: d.day, label: w.day(d.day, i), title: w.dayLong(d.day, view.days[0]), values: d.counts }))}
        height={300}
        adds={false}
      />
    </DashPanel>
  );
}

/** Les aléas annoncés et le plan qui les couvre ; absent pour un compte qui ne lit pas les plans. */
export function CoverPanel({ view, onOpen }: { view: WatchView; onOpen?: (hazard: HazardKind) => void }) {
  const v = useModules().veille;
  const c = v.cover;
  const w = useVigilance();
  const { n } = useFormat();
  const links = coverLinks(view.regions);
  if (!links) return null;
  const total = links.reduce((s, l) => s + l.value, 0);
  const bare = links.filter((l) => l.to === "none").reduce((s, l) => s + l.value, 0);
  return (
    <DashPanel
      title={c.title}
      className={SPAN.half}
      insight={bare > 0 ? tpl(c.insight, { n: n(bare), t: n(total) }) : c.full}
      empty={total === 0 && w.calm(c.empty, view.regions)}
      table={{ headers: [c.from, c.to, v.region], rows: links.map((l) => ({ key: `${l.from}-${l.to}`, cells: [w.hazard(l.from as HazardKind), c.state[l.to as Cover], n(l.value)] })) }}
    >
      <FlowDiagram
        label={c.title}
        links={links}
        nameOf={(side, key) => (side === "from" ? w.hazard(key as HazardKind) : c.state[key as Cover])}
        format={(k) => tpl(c.regions, { n: n(k) })}
        onOpen={onOpen && ((side, key) => (side === "from" ? () => onOpen(key as HazardKind) : undefined))}
        headers={{ from: c.from, to: c.to }}
      />
    </DashPanel>
  );
}

const SHOWN = 8;
const DAY = 86_400_000;

/** Les derniers changements de niveau notés par la station. */
export function ChangesPanel({ changes, today, at, className = SPAN.half }: { changes: readonly WatchChange[]; today: string; at: string; className?: string }) {
  const c = useModules().veille.changes;
  const w = useVigilance();
  const { n, when } = useFormat();
  const fresh = changes.filter((x) => Date.parse(at) - Date.parse(x.at) <= DAY);
  const up = fresh.filter((x) => x.to > x.from).length;
  return (
    <DashPanel title={c.title} className={className} insight={tpl(c.insight, { up: n(up), down: n(fresh.length - up) })} empty={changes.length === 0 && c.none}>
      <ol className="flex flex-col">
        {changes.slice(0, SHOWN).map((x, i) => {
          const rises = x.to > x.from;
          return (
            <li key={`${x.at}-${x.region}-${x.hazard}-${i}`} className="flex items-start gap-3 border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <time dateTime={x.at} className="w-[4.5rem] shrink-0 pt-px text-xs tabular-nums text-fg-3">{when(x.at)}</time>
              <Icon path={HAZARD_ICONS[x.hazard]} size={15} className={`mt-0.5 shrink-0 ${SIGNAL_TEXT[LEVEL_SIGNAL[x.to as Level]]}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-snug text-fg">
                  {tpl(c.line, { region: x.region, hazard: w.low(w.hazard(x.hazard)), from: w.low(w.level(x.from as Level)), to: w.low(w.level(x.to as Level)) })}
                </span>
                {x.date && x.province && <span className="block text-xs text-fg-3">{tpl(c.when, { day: w.dayLong(x.date, today), province: x.province })}</span>}
              </span>
              <span className={`shrink-0 text-xs font-semibold ${rises ? SIGNAL_TEXT[LEVEL_SIGNAL[x.to as Level]] : "text-fg-2"}`}>{rises ? c.up : c.down}</span>
            </li>
          );
        })}
      </ol>
    </DashPanel>
  );
}
