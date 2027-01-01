"use client";

// ============================================================================
// IRIS — schéma « de la mesure à la décision »
//
// Les cinq maillons de l'anticipation, chacun avec son chiffre du moment et
// celui qui le tient : mesurer, qualifier, confronter aux moyens, décider,
// agir. L'en-tête nomme le premier maillon qui ne suit pas. Chaque case mène à
// l'écran où l'étape se fait.
// ============================================================================

import type { ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { StepChain, type ChainStep } from "@/components/charts/StepChain";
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

type Step = Pick<ChainStep, "signal" | "value" | "sub" | "href" | "onOpen"> & { key: StepKey };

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

  return (
    <DashPanel title={c.title} className={SPAN.full} insight={said}>
      <StepChain
        label={c.title}
        steps={steps.map((s) => ({ ...s, icon: ICON[s.key], title: c.step[s.key], label: c.label[s.key], who: c.who[s.key], act: s.onOpen ? c.open_level : undefined }))}
      />
    </DashPanel>
  );
}
