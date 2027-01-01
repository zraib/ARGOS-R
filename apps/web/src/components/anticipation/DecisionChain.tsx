"use client";

// ============================================================================
// IRIS — schéma « de la mesure à la décision »
//
// Les cinq maillons de l'anticipation, chacun avec son chiffre du moment et
// celui qui le tient : mesurer, qualifier, confronter aux moyens, décider,
// agir. L'en-tête nomme le premier maillon qui ne suit pas. Chaque case mène à
// l'écran où l'étape se fait. Au bureau, cinq cases reliées ; au téléphone,
// elles se suivent de haut en bas.
// ============================================================================

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SIGNAL_EDGE, SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_SIGNAL, levelSignal, useVigilance } from "@/components/anticipation/parts";
import { chainNews, feedsDown, levelLags } from "@/lib/anticipation/chain";
import { ACT_LEVEL, regionsFrom, triggeredPlans, type WatchView } from "@/lib/anticipation/vigilance";

type StepKey = "measure" | "rate" | "compare" | "decide" | "act";

const ICON: Record<StepKey, string> = {
  measure: NAV_ICONS.trackers,
  rate: UI_ICONS.eye,
  compare: UI_ICONS.scale,
  decide: UI_ICONS.bell,
  act: NAV_ICONS.plans,
};

interface Step {
  key: StepKey;
  signal: Signal;
  value: string;
  sub: string;
  /** Où l'étape se fait ; absent quand l'écran n'est pas ouvert à ce compte. */
  href?: string | null;
  onOpen?: () => void;
}

export function DecisionChain({ view, hrefOf }: { view: WatchView; hrefOf: (key: "prediction" | "plans" | "orsec") => string | null }) {
  const m = useModules();
  const c = m.veille.chain;
  const levels = m.dispositif.alert.levels;
  const w = useVigilance();
  const { n, time } = useFormat();
  const alert = useArgos((s) => s.alertLevel);
  const orsec = useArgos((s) => s.orsecBoard);
  const openCommand = useArgos((s) => s.openCommand);

  const down = feedsDown(view.feeds);
  const sources = (list: readonly (keyof typeof m.veille.source)[]) => list.map((k) => m.veille.source[k]).join(", ");
  const readAt = view.feeds.map((f) => f.at).filter((x): x is string => x !== null).sort()[0];
  const high = regionsFrom(view.regions, ACT_LEVEL);
  const worst = view.regions[0]?.level ?? null;
  const red = view.gaps.filter((g) => g.level === 4).length;
  const plans = triggeredPlans(view.regions);
  const readsPlans = view.regions.some((r) => r.cover);
  const active = orsec?.activation.active ?? null;

  const steps: Step[] = [
    {
      key: "measure",
      signal: down.length === 0 ? "ok" : down.length === view.feeds.length ? "crit" : "warn",
      value: `${n(view.feeds.length - down.length)} ${tpl(c.of, { n: n(view.feeds.length) })}`,
      sub: down.length > 0 ? tpl(c.down, { list: sources(down) }) : readAt ? tpl(c.read_at, { t: time(readAt) }) : m.veille.unknown,
    },
    {
      key: "rate",
      signal: levelSignal(worst),
      value: worst === null ? "—" : n(high.length),
      sub: worst === null ? m.veille.unknown : tpl(c.yellow, { n: n(view.regions.filter((r) => r.level === 2).length) }),
      href: hrefOf("prediction"),
    },
    {
      key: "compare",
      signal: red > 0 ? "crit" : view.gaps.length > 0 ? "high" : worst === null ? "idle" : "ok",
      value: worst === null ? "—" : n(view.gaps.length),
      sub: worst === null ? m.veille.unknown : tpl(c.red_gaps, { n: n(red) }),
      href: "#a-traiter",
    },
    {
      key: "decide",
      // Le niveau garde sa couleur ; il passe à l'ambre quand il est en retard sur la vigilance.
      signal: levelLags(worst, alert) ? "warn" : LEVEL_SIGNAL[alert],
      value: n(alert),
      sub: levels[alert],
      onOpen: () => openCommand({ kind: "alert" }),
    },
    {
      key: "act",
      signal: active || plans.length > 0 ? "info" : "idle",
      value: readsPlans ? n(plans.length) : "—",
      sub: active === null ? c.orsec_unread : active ? c.orsec_on : c.orsec_off,
      href: hrefOf("plans") ?? hrefOf("orsec"),
    },
  ];

  const news = chainNews(view, alert);
  const said: ReactNode =
    news.kind === "down" || news.kind === "never"
      ? tpl(c.say[news.kind], { list: sources(news.feeds) })
      : news.kind === "level"
        ? tpl(c.say.level, { region: news.region.region, level: w.low(w.level(news.level)), alert: levels[alert] })
        : news.kind === "gaps"
          ? tpl(c.say.gaps, { n: n(news.n), region: news.first.region, hazard: w.low(w.hazard(news.first.hazard)) })
          : c.say[news.kind];

  const node = (s: Step) => {
    const body = (
      <>
        <span aria-hidden className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${SIGNAL_EDGE[s.signal]}`} />
        <span className="flex items-center gap-2 text-xs font-semibold text-fg">
          <Icon path={ICON[s.key]} size={15} className="shrink-0 text-sec" />
          {c.step[s.key]}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={`text-2xl font-semibold leading-none tabular-nums ${s.signal === "idle" || s.signal === "ok" ? "text-fg" : SIGNAL_TEXT[s.signal]}`}>{s.value}</span>
          <span className="min-w-0 text-xs leading-snug text-fg-2">{c.label[s.key]}</span>
        </span>
        <span className="text-[11px] leading-snug text-fg-3">{s.sub}</span>
        <span className="mt-auto border-t border-line/70 pt-1.5 text-[11px] leading-snug text-fg-3">{c.who[s.key]}</span>
      </>
    );
    const box = "relative flex h-full w-full min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-surface py-2.5 pe-3 ps-3.5 text-start";
    const live = `${box} transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2`;
    if (s.onOpen) return <button type="button" title={c.open_level} className={live} onClick={s.onOpen}>{body}</button>;
    if (s.href?.startsWith("#")) return <a href={s.href} className={live}>{body}</a>;
    return s.href ? <Link href={s.href} className={live}>{body}</Link> : <div className={box}>{body}</div>;
  };

  return (
    <DashPanel title={c.title} className={SPAN.full} insight={said}>
      <ol className="flex flex-col lg:flex-row lg:items-stretch">
        {steps.map((s, i) => (
          <Fragment key={s.key}>
            {i > 0 && (
              <li role="presentation" aria-hidden className="flex shrink-0 items-center justify-center text-line-strong max-lg:h-5 lg:w-7">
                <svg width={22} height={12} className="max-lg:rotate-90 rtl:lg:rotate-180">
                  <path d="M0,6H15" stroke="currentColor" strokeWidth={1.5} />
                  <path d="M14,1.5L21,6L14,10.5Z" fill="currentColor" />
                </svg>
              </li>
            )}
            <li className="min-w-0 lg:flex-1 lg:basis-0">{node(s)}</li>
          </Fragment>
        ))}
      </ol>
    </DashPanel>
  );
}
