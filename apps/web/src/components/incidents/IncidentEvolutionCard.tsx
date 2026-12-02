"use client";

import { Pill, type Tone } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import type { IncidentEvolution, EvolutionTrend } from "@/lib/ai/risk/incidentEvolution";
import type { RiskLevel } from "@/lib/ai/risk/types";

// Quatre niveaux, la rampe des niveaux d'alerte : rouge, orange, ambre, vert.
// La pastille, le chiffre et la jauge d'un même niveau portent la même teinte
// — et la pastille en écrit toujours le nom, pour qui ne distingue pas les
// couleurs.
const LEVEL: Record<RiskLevel, { tone: Tone; text: string; bar: string }> = {
  critique: { tone: "red", text: "text-red-700 dark:text-danger-400", bar: "bg-danger-500" },
  eleve: { tone: "orange", text: "text-orange-800 dark:text-orange-400", bar: "bg-orange-500" },
  modere: { tone: "amber", text: "text-amber-800 dark:text-amber-400", bar: "bg-amber-500" },
  faible: { tone: "green", text: "text-emerald-700 dark:text-emerald-400", bar: "bg-emerald-500" },
};

const TREND_ICON: Record<EvolutionTrend, string> = {
  aggravation: UI_ICONS.alert,
  stable: UI_ICONS.scale,
  amelioration: UI_ICONS.check,
};

/** Teinte d'un signal selon son poids dans le score (mêmes seuils que les niveaux). */
const factorBar = (pct: number) => (pct >= 75 ? "bg-danger-500" : pct >= 50 ? "bg-orange-500" : pct >= 25 ? "bg-amber-500" : "bg-emerald-500");

const SUBHEAD = "mb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3";

/**
 * Carte Évolution IA — 2 modes, minimaliste et lisible :
 *  - compact : ligne tableau (score + niveau + tendance)
 *  - full    : fiche — score, prob, horizon, scénario, top signaux, 3 actions
 */
export function IncidentEvolutionCard({ ev, compact }: { ev: IncidentEvolution; compact?: boolean }) {
  const m = useModules();
  const fmt = useFormat();
  const e = m.operations.evolution;
  const age = m.operations.age;
  const lv = LEVEL[ev.level];
  const levelLabel: Record<RiskLevel, string> = {
    critique: m.situational.niv_critique,
    eleve: m.situational.niv_eleve,
    modere: m.situational.niv_modere,
    faible: m.situational.niv_faible,
  };
  const trendLabel: Record<EvolutionTrend, string> = {
    aggravation: e.trend_worse,
    stable: e.trend_stable,
    amelioration: e.trend_better,
  };
  const scoreClean = Math.round(ev.score);
  const horizon = ev.horizonMin < 60 ? tpl(age.min, { n: ev.horizonMin }) : tpl(age.hours, { h: Math.floor(ev.horizonMin / 60), m: String(ev.horizonMin % 60).padStart(2, "0") });
  const prob = Math.round(ev.probabilityPct);

  if (compact) {
    return (
      <div className="flex flex-col gap-1 py-0.5">
        <div className="flex items-center gap-1.5">
          <span className={`font-mono text-xs font-bold tabular-nums ${lv.text}`}>{tpl(e.score, { n: scoreClean })}</span>
          <Pill tone={lv.tone} label={levelLabel[ev.level]} />
        </div>
        <div className="flex items-center gap-1 text-[11px] text-fg-2">
          <Icon path={TREND_ICON[ev.trend]} size={11} className={lv.text} />
          {trendLabel[ev.trend]}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface-2 p-4">
      {/* ==== BLOC SYNTHÈSE (en-tête) ==== */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-4">
          <div className="flex items-baseline gap-1 leading-none">
            <span className={`font-mono text-[28px] font-bold leading-none tabular-nums ${lv.text}`}>{scoreClean}</span>
            <span className="text-xs font-medium text-fg-3">{e.out_of}</span>
          </div>
          <div className="flex flex-col items-start gap-1.5">
            <Pill tone={lv.tone} label={levelLabel[ev.level]} />
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-2">
              <Icon path={TREND_ICON[ev.trend]} size={12} className={lv.text} />
              {trendLabel[ev.trend]}
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_auto] items-baseline gap-x-4 gap-y-1 text-sm">
          <dt className="text-xs text-fg-3">{e.probability}</dt>
          <dd className="text-end font-mono font-bold tabular-nums text-fg">{fmt.pct(prob)}</dd>
          <dt className="text-xs text-fg-3">{e.horizon}</dt>
          <dd className="text-end font-semibold tabular-nums text-fg">{horizon}</dd>
        </dl>
      </div>

      {/* ==== JAUGE COURTE ==== */}
      <ProgressBar value={Math.max(2, ev.score)} fill={lv.bar} height="h-2" />

      {/* ==== SCÉNARIO (1 phrase) ==== */}
      <p className="text-[13px] leading-relaxed text-fg">{ev.scenario}</p>

      {/* ==== DÉTAIL DES 9 FACTEURS (visible en modale uniquement) ==== */}
      <div>
        <h4 className={SUBHEAD}>{e.signals}</h4>
        <ul className="flex flex-col gap-1.5">
          {ev.factors.map((f) => {
            const pct = Math.round(f.rawScore * 100);
            return (
              <li key={f.label} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-surface px-2.5 py-1.5">
                <span className="min-w-[10rem] flex-1 text-xs leading-snug text-fg">{f.label}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="w-[100px]">
                    <ProgressBar value={Math.max(2, pct)} fill={factorBar(pct)} />
                  </span>
                  <span className="w-10 text-end font-mono text-xs tabular-nums text-fg-2">{fmt.pct(pct)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* ==== 3 ACTIONS RECOMMANDÉES ==== */}
      <div>
        <h4 className={SUBHEAD}>{e.actions}</h4>
        <ol className="flex flex-col gap-1.5">
          {ev.actions.map((a, i) => (
            <li key={i} className="flex items-start gap-2.5 rounded-lg bg-surface px-3 py-2">
              {/* Le rang dit la priorité ; la première action seule porte l'accent. */}
              <span className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${i === 0 ? "bg-accent-fill text-accent-on" : "bg-surface-3 text-fg-2"}`}>{i + 1}</span>
              <span className="text-[13px] leading-snug text-fg">{a}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
