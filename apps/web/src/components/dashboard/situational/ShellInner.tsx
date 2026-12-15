"use client";

import { type ReactNode } from "react";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import type { SituationalAwareness } from "@/lib/ai/situational/types";
import { saText } from "@/lib/ai/situational/text";
import { BADGE, cn, LEVEL_META, TONE_CLS, type ToneFill } from "@/components/dashboard/situational/shared";
import { Icon } from "@/components/dashboard/situational/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScoreGauge } from "@/components/dashboard/situational/ScoreGauge";
import { HotspotsBars } from "@/components/dashboard/situational/HotspotsBars";
import { ForeBars } from "@/components/dashboard/situational/ForeBars";
import { FactorBars } from "@/components/dashboard/situational/FactorBars";
import { RiskBars } from "@/components/dashboard/situational/RiskBars";
import { MetricBar } from "@/components/dashboard/situational/MetricBar";

/** Méta discrète posée à droite d'un titre de panneau. */
function Meta({ children }: { children: ReactNode }) {
  return <span className="text-xs tabular-nums text-fg-3">{children}</span>;
}

/**
 * Corps de la conscience situationnelle, dans l'ordre où un officier la lit :
 * le niveau global et son score, les points chauds, ce qui pèse (facteurs,
 * risques imminents), puis ce qui vient (anticipations, flux, stocks).
 *
 * Quand le moteur IA ne répond pas, le calcul retombe sur le moteur de règles :
 * les indicateurs restent justes, seule la synthèse rédigée manque. L'écran le
 * DIT, d'un bandeau calme — ce n'est pas une panne.
 *
 * Les textes du moteur de règles sont des phrases du dictionnaire : ils
 * s'écrivent ici, dans la langue de l'interface. Ceux du modèle sont du texte
 * libre, posé avec `dir="auto"` — sa langue n'est pas forcément celle de l'écran.
 */
export function ShellInner({
  sa, loading, model, unchanged, onRefresh, shell,
}: {
  sa: SituationalAwareness;
  loading: boolean;
  model?: string;
  /** Le dernier rafraîchissement demandé n'a rien changé : on le dit à l'opérateur. */
  unchanged: boolean;
  onRefresh: () => void;
  shell: (children: ReactNode) => ReactNode;
}) {
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const lm = LEVEL_META[sa.niveauGlobal];
  const score = Math.max(0, Math.min(100, Math.round(sa.scoreGlobal)));
  const flux = sa.predictions.flux6h;
  const stock = sa.predictions.stockCritique;
  const tendance = a.pred.trend[flux.tendance === "↗ en hausse" ? "up" : flux.tendance === "↘ en baisse" ? "down" : "stable"];
  const tonStock: ToneFill = stock.niveau === "alerte" ? "critique" : stock.niveau === "attention" ? "tendu" : "nominal";
  // Jour et heure : une analyse gardée de la veille ne doit pas se lire comme celle du moment.
  const heure = fmt.dayTime(sa.generatedAt);
  /** Patients attendus : toujours signé, « +42 ». */
  const fluxAttendu = `+${fmt.n(flux.total)}`;
  const ruptures = stock.ruptures.map((r) => saText(r, a.pred.sa, fmt));
  /** La liste ne cite que les quatre articles les plus touchés ; le compte, lui, est complet. */
  const nRuptures = stock.meta?.nRuptures ?? ruptures.length;

  const chiffres: { label: string; value: string }[] = [
    { label: a.pred.kpi_incidents, value: fmt.n(sa.totalIncidents) },
    { label: a.pred.kpi_hotspots, value: fmt.n(sa.pointsChauds.length) },
    { label: a.pred.kpi_factors, value: fmt.n(sa.facteursCritiques.length) },
    { label: a.pred.kpi_flow, value: fluxAttendu },
  ];

  return shell(
    <>
      {/* ==== Barre d'outils : d'où vient le calcul, de quand, et l'actualisation ==== */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-medium text-fg-2">
          <Icon name={sa.fromAI ? "copilot" : "scale"} className="h-3.5 w-3.5 text-fg-3" />
          {sa.fromAI ? (model ? tpl(a.pred.engine_ai_model, { model }) : a.pred.engine_ai) : a.pred.engine_rules}
        </span>
        <time dateTime={new Date(sa.generatedAt).toISOString()} className="text-xs tabular-nums text-fg-3">
          {tpl(a.pred.updated_at, { t: heure })}
        </time>
        <div className="ms-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          <span role="status" aria-live="polite" className="text-xs text-fg-2">
            {loading ? m.situational.analyzing : unchanged ? a.pred.unchanged : ""}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="btn-secondaire min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]"
          >
            <Icon name="refreshCw" className={cn("h-4 w-4", loading && "animate-spin motion-reduce:animate-none")} />
            {loading ? a.pred.refreshing : a.pred.refresh}
          </button>
        </div>
      </div>

      {/* ==== Moteur IA injoignable : un état annoncé, pas une panne ==== */}
      {!sa.fromAI && (
        <div role="status" className="carte flex items-start gap-3 border-amber-500/40 p-3.5 sm:items-center sm:p-4">
          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE_CLS.tendu.chip)}>
            <Icon name="power" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-fg">{a.pred.offline_title}</h2>
              <span className={cn(BADGE, TONE_CLS.tendu.badge)}>{a.pred.offline_badge}</span>
            </div>
            <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-fg-2">{a.pred.offline_text}</p>
          </div>
        </div>
      )}

      {/* ==== Niveau global : la jauge, le niveau écrit, la synthèse, quatre chiffres ==== */}
      <section
        aria-labelledby="cs-niveau"
        className="carte grid gap-5 p-4 sm:p-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center xl:grid-cols-[auto_minmax(0,1fr)_minmax(280px,360px)]"
      >
        <div className="flex justify-center">
          <ScoreGauge value={score} stroke={lm.stroke} />
        </div>

        <div className="min-w-0">
          <p className="surtitre">{m.situational.level_global}</p>
          <h2 id="cs-niveau" className={cn("mt-1 flex items-center gap-2.5 text-2xl font-semibold tracking-tight", lm.text)}>
            <span aria-hidden className="relative flex h-2.5 w-2.5 shrink-0">
              {lm.pulse && <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:hidden", lm.dot)} />}
              <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", lm.dot)} />
            </span>
            {m.situational[lm.labelKey]}
          </h2>
          <p className="surtitre mt-4">{m.situational.synthesis_label}</p>
          <p dir="auto" className="mt-1 max-w-3xl text-sm leading-relaxed text-fg rtl:text-right">{saText(sa.synthese, a.pred.sa, fmt)}</p>
        </div>

        <dl className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4 xl:col-span-1 xl:grid-cols-2">
          {chiffres.map((c) => (
            // Le libellé précède la valeur dans le document ; la colonne inversée
            // pose le chiffre au-dessus.
            <div key={c.label} className="flex flex-col-reverse justify-end rounded-xl border border-line bg-surface-2 px-3 py-2.5">
              <dt className="mt-1.5 text-xs leading-tight text-fg-2">{c.label}</dt>
              {/* Isolé du sens d'écriture : en arabe, « +7 » s'afficherait « 7+ ». */}
              <dd className="text-2xl font-semibold leading-none tabular-nums text-fg"><bdi>{c.value}</bdi></dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ==== Points chauds ==== */}
      <Panel
        title={m.situational.hotspots}
        subtitle={sa.pointsChauds.length ? tpl(m.situational.hb_summary, { z: fmt.n(sa.pointsChauds.length), n: fmt.n(sa.totalIncidents) }) : undefined}
        actions={<Meta>{tpl(a.pred.zones, { n: fmt.n(sa.pointsChauds.length) })}</Meta>}
      >
        <HotspotsBars data={sa.pointsChauds} totalIncidents={sa.totalIncidents} />
      </Panel>

      {/* ==== Ce qui pèse : facteurs critiques, risques imminents ==== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={m.situational.critical_factors} actions={<Meta>{tpl(a.pred.detected, { n: fmt.n(sa.facteursCritiques.length) })}</Meta>}>
          <FactorBars data={sa.facteursCritiques} />
        </Panel>
        <Panel title={m.situational.imminent_risks} actions={<Meta>{a.pred.horizons}</Meta>}>
          <RiskBars risks={sa.risquesProchaines} />
        </Panel>
      </div>

      {/* ==== Ce qui vient : anticipations, flux, stocks ==== */}
      <Panel title={m.situational.anticipations} actions={<Meta>{a.pred.forecast_window}</Meta>}>
        <ForeBars forecasts={sa.predictions} debug={sa} />
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={m.situational.flow6h} actions={<Meta>{tendance}</Meta>}>
          <MetricBar
            icon="activity"
            title={tendance}
            subtitle={a.pred.flow_basis}
            big={fluxAttendu}
            bigUnit={flux.total === 1 ? a.pred.patient_one : a.pred.patients}
            pct={Math.max(0, Math.min(100, (flux.total / 300) * 100))}
            ton={flux.tendance === "↗ en hausse" ? "tendu" : "neutre"}
          />
        </Panel>
        <Panel title={m.situational.stock_breaks} actions={<span className={cn(BADGE, TONE_CLS[tonStock].badge)}>{a.pred.stock[stock.niveau]}</span>}>
          <MetricBar
            icon="package"
            title={stock.niveau === "alerte" ? m.situational.stock_critical : stock.niveau === "attention" ? m.situational.stock_moderate : m.situational.stock_nominal}
            subtitle={ruptures.length ? ruptures.slice(0, 3).join(" · ") : m.situational.stock_nominal}
            big={fmt.n(nRuptures)}
            bigUnit={nRuptures > 1 ? a.pred.break_many : nRuptures === 1 ? a.pred.break_one : undefined}
            pct={stock.niveau === "alerte" ? 95 : stock.niveau === "attention" ? 65 : 15}
            ton={tonStock}
          />
        </Panel>
      </div>
    </>,
  );
}
