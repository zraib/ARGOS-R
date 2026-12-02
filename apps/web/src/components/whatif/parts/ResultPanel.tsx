"use client";

import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { sevBadge, typeLabel } from "@/lib/helpers";
import type { Incident } from "@/lib/types";
import type { WhatIfContext, WhatIfImpact, WhatIfSubMetric } from "@/lib/ai/whatif/types";
import { actionLabel, factorLabel, interpretText, probabilityText, regionName } from "@/lib/ai/whatif/texts";
import { DELTA_ICONS, beforeAfter, fmtDuration, signed } from "@/components/whatif/parts/shared";
import { affectedOf, casualtiesOf } from "@/components/whatif/parts/BasePanel";
import { BeforeAfter } from "@/components/whatif/parts/BeforeAfter";
import { DeltaBadge } from "@/components/whatif/parts/DeltaBadge";
import { Gauge } from "@/components/whatif/parts/Gauge";
import { HorizonRow } from "@/components/whatif/parts/HorizonRow";
import { MetricBar } from "@/components/whatif/parts/MetricBar";
import { StepTitle } from "@/components/whatif/parts/StepNav";

type ImpactClass = WhatIfImpact["impactClass"];

// Lecture d'ensemble du scénario : une teinte d'état, toujours doublée d'une
// icône et du libellé de la classe.
const VERDICT: Record<ImpactClass, { box: string; icon: string; iconCls: string }> = {
  fort_amelioration: { box: "border-emerald-600/40 bg-emerald-500/10", icon: UI_ICONS.check, iconCls: "text-emerald-700 dark:text-emerald-400" },
  amelioration: { box: "border-emerald-600/30 bg-emerald-500/10", icon: UI_ICONS.check, iconCls: "text-emerald-700 dark:text-emerald-400" },
  neutre: { box: "border-line bg-surface-2", icon: UI_ICONS.info, iconCls: "text-fg-3" },
  degradation: { box: "border-danger-500/30 bg-danger-500/10", icon: UI_ICONS.alert, iconCls: "text-red-700 dark:text-danger-400" },
  forte_degradation: { box: "border-danger-500/50 bg-danger-500/10", icon: UI_ICONS.alert, iconCls: "text-red-700 dark:text-danger-400" },
};

const PRIORITY_TONE: Record<1 | 2 | 3, Tone> = { 1: "red", 2: "amber", 3: "gray" };

/** Étape 3 : ce que le scénario change — le risque global, puis ses échéances, ses facteurs, ses zones. */
export function ResultPanel({
  incident,
  ctx,
  impact,
  changed,
}: {
  incident: Incident;
  ctx: WhatIfContext;
  impact: WhatIfImpact;
  /** Nombre de leviers écartés de leur valeur de base. */
  changed: number;
}) {
  const t = useDict();
  const md = useModules();
  const w = md.whatif;
  const m = md.simu.whatif;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);

  const { before, after } = beforeAfter(impact.baseline.score, impact.deltaScore);
  const verdict = VERDICT[impact.impactClass];
  const classLabel: Record<ImpactClass, string> = {
    fort_amelioration: m.cls_fort_amelioration,
    amelioration: m.cls_amelioration,
    neutre: m.cls_neutre,
    degradation: m.cls_degradation,
    forte_degradation: m.cls_forte_degradation,
  };

  /** Ce que mesure chaque facteur, en clair : les chiffres bruts derrière le score. */
  const detail = (key: WhatIfSubMetric["key"]): string | undefined => {
    if (key === "casualties") {
      const c = casualtiesOf(incident);
      const aff = affectedOf(incident);
      return tpl(w.casualties_line, { d: c.dead, b: c.injured, m: c.missing }) + (aff ? tpl(w.affected_suffix, { a: aff }) : "");
    }
    if (key === "severity") {
      return tpl(w.type_sev, { type: typeLabel(incident.type, incidentTypes, lang), sev: sevBadge(incident.sev, t).label });
    }
    if (key === "deployedCap") {
      return tpl(m.units_line, { n: f.n(ctx.deployedUnits), b: incident.sev === "high" ? 8 : incident.sev === "medium" ? 4 : 2 });
    }
    if (key === "hospitalSat") return tpl(m.hosp_line, { p: f.pct(Math.round(ctx.hospitalSatPct)), n: f.n(ctx.nearbyHospitals) });
    if (key === "weatherImpact") return tpl(m.weather_line, { w: f.n(Math.round(ctx.windKmh)), r: f.n(Math.round(ctx.rain24Mm)) });
    if (key === "seismicImpact") {
      return ctx.seismicEffectiveMag > 0
        ? tpl(m.quake_line, { m: f.n(ctx.seismicEffectiveMag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
        : w.no_quake;
    }
    // Plages indicatives, alignées sur le score de durée du moteur.
    const d = ctx.durationMin;
    const qual = d < 60 ? w.dur_recent : d < 180 ? w.dur_deploying : d < 480 ? w.dur_prolonged : w.dur_critical;
    return tpl(w.elapsed_line, { d: fmtDuration(d, m), q: qual });
  };

  const horizons = [
    { key: "h6", label: w.h6_long, base: impact.baseline.h6, sim: impact.simulated.h6 },
    { key: "h12", label: w.h12_long, base: impact.baseline.h12, sim: impact.simulated.h12 },
    { key: "h24", label: w.h24_long, base: impact.baseline.h24, sim: impact.simulated.h24 },
  ];

  return (
    <>
      <Panel title={<StepTitle n={3}>{m.step_result}</StepTitle>} subtitle={m.result_sub}>
        <div className="flex flex-col gap-4">
          {/* Le chiffre qui résume tout : le risque global, avant et après. */}
          <div>
            <h3 className="surtitre">{w.risk_evolution}</h3>
            <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-3">
              <div className="flex items-end gap-3 tabular-nums">
                <div>
                  <div className="text-xs text-fg-2">{m.before}</div>
                  <div className="text-3xl font-semibold leading-none text-fg-2">{before}</div>
                </div>
                <Icon path={DELTA_ICONS.to} size={20} strokeWidth={2} className="mb-1 text-fg-3 rtl:rotate-180" />
                <div>
                  <div className="text-xs text-fg-2">{m.after}</div>
                  <div className="text-4xl font-semibold leading-none text-fg">{after}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pb-0.5">
                <DeltaBadge delta={impact.deltaScore} suffix={w.unit_pts} size="md" />
                <span className="text-sm font-semibold text-fg">{classLabel[impact.impactClass]}</span>
              </div>
            </div>
            <div className="mt-2">
              <Gauge before={before} after={impact.simulated.score} delta={impact.deltaScore} height="h-2.5" />
            </div>
            <p className="mt-1 text-xs text-fg-2">
              {m.scale_hint} <span className="text-fg-3">({w.delta_hint})</span>
            </p>
          </div>

          {changed === 0 ? (
            <p className="flex items-start gap-2.5 rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-[13px] leading-relaxed text-fg-2" role="status">
              <Icon path={UI_ICONS.sliders} size={16} className="mt-0.5 shrink-0 text-fg-3" />
              {m.unchanged}
            </p>
          ) : (
            <p className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] leading-relaxed text-fg ${verdict.box}`} role="status">
              <Icon path={verdict.icon} size={16} strokeWidth={2} className={`mt-0.5 shrink-0 ${verdict.iconCls}`} />
              <span className="min-w-0 flex-1">{interpretText(impact, m, f)}</span>
            </p>
          )}

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="surtitre">{w.horizons}</h3>
              <p className="text-xs text-fg-3">{m.horizons_sub}</p>
            </div>
            <ul className="mt-2 grid gap-2 sm:grid-cols-3">
              {horizons.map((h) => (
                <HorizonRow key={h.key} label={h.label} base={h.base.score} sim={h.sim.score} delta={h.sim.deltaScore} probLabel={probabilityText(h.sim, m, f)} />
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      <Panel title={m.factors_title} subtitle={m.factors_sub} flush>
        <ul className="divide-y divide-line">
          {impact.simulated.subMetrics.map((metric, i) => (
            <MetricBar
              key={metric.key}
              label={factorLabel(metric.key, m)}
              metric={metric}
              base={impact.baseline.subMetrics[i]?.value ?? metric.value}
              detail={detail(metric.key)}
            />
          ))}
        </ul>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <Panel title={w.impact_zones} subtitle={m.zones_sub} flush>
          <ul className="divide-y divide-line">
            {impact.simulated.regions.map((r) => {
              const base = r.score - r.delta;
              return (
                <li key={r.rank} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    {/* Le nom d'une zone vient souvent des données : il garde son sens de lecture. */}
                    <span dir="auto" className="min-w-0 truncate text-[13px] font-medium text-fg">
                      {regionName(r, m)}
                    </span>
                    <span className="flex shrink-0 items-center gap-2.5">
                      <BeforeAfter before={base} after={r.score} className="text-[13px]" />
                      <DeltaBadge delta={r.delta} />
                    </span>
                  </div>
                  <Gauge before={base} after={r.score} delta={r.delta} height="h-1.5" />
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={w.recommended_actions} subtitle={m.actions_sub} flush>
          <ol className="divide-y divide-line">
            {impact.topActions.map((a, i) => (
              <li key={a.key} className="flex items-start gap-3 px-4 py-3">
                <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-xs font-semibold tabular-nums text-fg-2">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium leading-snug text-fg">{actionLabel(a, m)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-2">
                    <Pill tone={PRIORITY_TONE[a.priority]} label={tpl(m.priority, { n: a.priority })} />
                    {/* Le nombre signé est isolé de gauche à droite : en arabe, son signe reste devant lui. */}
                    {tpl(m.action_impact, { n: `\u2066${signed(a.estimatedImpact)}\u2069` })}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}
