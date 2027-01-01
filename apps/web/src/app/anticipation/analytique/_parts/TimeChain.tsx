"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { StepChain } from "@/components/charts/StepChain";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { ENOUGH, LANES, slowestStep, type Review, type StepKey } from "@/lib/retex";
import { useReviewWords } from "./words";

const ICON: Record<StepKey, string> = {
  alert_accept: UI_ICONS.check,
  accept_depart: NAV_ICONS.dispatch,
  depart_onsite: UI_ICONS.pin,
  triage_evac: KPI_ICONS.incidents,
  evac_admit: KPI_ICONS.beds,
};

/** Le schéma des délais : l'unité, de l'ordre à la zone ; le blessé, du tri au lit. L'étape la plus longue ressort. */
export function TimeChain({ review }: { review: Review }) {
  const c = useModules().anticipation.review.chain;
  const w = useReviewWords();
  const { n } = useFormat();
  const slowest = slowestStep(review.steps);

  const lane = (key: keyof typeof LANES) => {
    const steps = LANES[key].flatMap((k) => review.steps.find((s) => s.key === k) ?? []);
    if (steps.length === 0) return null;
    return (
      <section aria-label={c.lane[key]}>
        <h3 className="surtitre mb-2">{c.lane[key]}</h3>
        <StepChain
          label={c.lane[key]}
          steps={steps.map((s) => ({
            key: s.key,
            icon: ICON[s.key],
            title: c.step[s.key],
            signal: s === slowest && steps.length > 1 ? "warn" : "info",
            value: w.lasts(s.median),
            label: c.half,
            sub: tpl(s.samples >= ENOUGH ? c.nine : c.longest, { t: w.lasts(s.slow) }),
            who: tpl(c.samples, { n: n(s.samples) }),
          }))}
        />
      </section>
    );
  };

  return (
    <DashPanel
      title={c.title}
      className={SPAN.full}
      empty={review.steps.length === 0 && c.none}
      insight={review.arrival && slowest ? tpl(c.insight, { t: w.lasts(review.arrival.median), step: c.step[slowest.key] }) : c.partial}
    >
      <div className="flex flex-col gap-4">
        {lane("unit")}
        {lane("care")}
      </div>
    </DashPanel>
  );
}
