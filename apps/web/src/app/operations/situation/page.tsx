"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { ChartCard, type ChartDatum } from "@/components/charts/ChartCard";
import { LineAreaChart } from "@/components/charts/LineAreaChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { SERIE } from "@/components/charts/palette";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { occBarClass, sevBadge, typeLabel } from "@/lib/helpers";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { aggregateCasualties, filterActiveIncidents, incidentColor, semanticChipsForType } from "@/lib/derive";
import { freeBeds, isReported } from "@/lib/hospitals";
import { tpl } from "@/lib/i18n/format";
import type { HospitalKind, Incident, Lang } from "@/lib/types";
import SituationalAwarenessPanel from "@/components/dashboard/SituationalAwarenessPanel";
import { IncidentsPanel } from "@/components/dashboard/DashboardIncidentBlocks";
import { IncidentDetailModal } from "@/components/dashboard/IncidentDetailModal";
import { casualtyLabelOf, casualtyLabels } from "@/components/incidents/incidentView";

// ============================================================================
// Situation nationale — le tableau de bord du pays.
//
// - les chiffres clés prennent `StatTile`, le panneau `Panel` : les mêmes
//   pièces que le reste de la plateforme ;
// - chaque tuile garde son bouton « Agrandir » : la miniature montre la forme,
//   la modale montre le DÉTAIL — graphique plus grand + table des valeurs
//   exactes (un graphique seul n'est pas lisible par un lecteur d'écran, la
//   table l'est) ;
// - le bandeau de la coquille porte déjà le titre de la page : aucun titre
//   redondant, la donnée d'abord ;
// - une couleur ne dit qu'un état (critique, tendu, nominal). La teinte d'un
//   type d'incident n'est qu'une pastille de repère à côté de son nom.
// ============================================================================

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

type TileId = "evolution" | "casualties" | "moyens" | "hospitals" | "severity" | "feed" | "incidents";

export default function DashboardPage() {
  const t = useDict();
  const m = useModules();
  const si = m.operations.situation;
  const incidents = useArgos((s) => s.incidents);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const feed = useArgos((s) => s.feed);
  const dashStats = useArgos((s) => s.dashStats);
  const situational = useArgos((s) => s.situationalAwareness);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const lang = useArgos((s) => s.lang) as Lang;

  const [expanded, setExpanded] = useState<TileId | null>(null);
  const [selIncident, setSelIncident] = useState<Incident | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);
  /**
   * Onglet actif : vue opérationnelle (tuiles) ou analyse IA (conscience
   * situationnelle). Le panneau IA mérite son propre onglet, pas une case de
   * grille de 920 px.
   */
  const [view, setView] = useState<"ops" | "ia">("ops");

  const activeInc = filterActiveIncidents(incidents).length;
  // Lits libres : seulement ceux que les établissements ont DÉCLARÉS — un
  // établissement sans déclaration n'a pas « tous ses lits libres ».
  const reported = hospitals.filter(isReported);
  const unreported = hospitals.length - reported.length;
  const bedsFixed = reported.reduce((a, h) => a + (freeBeds(h) ?? 0), 0);
  const bedsField = fieldHosps.reduce((a, f) => a + Math.max(0, f.cap - f.occ), 0);
  const hasBeds = reported.length > 0 || fieldHosps.length > 0;
  // Unités et effectifs : le registre des unités, rien d'autre.
  const deployedUnits = units.filter((u) => u.dispo === "deployed");
  const effDeployed = deployedUnits.reduce((a, u) => a + u.eff, 0);
  const effTotal = units.reduce((a, u) => a + u.eff, 0);
  const fmtInt = (n: number) => n.toLocaleString(lang === "ar" ? "ar-MA" : lang);
  const dimLabels = useMemo(() => casualtyLabels(m), [m]);

  // 5e KPI : niveau global de conscience situationnelle (IA + repli).
  const kpiSA = useMemo(() => {
    if (!situational) return null;
    const levelMap: Record<Lowercase<typeof situational.niveauGlobal>, { tint: "danger" | "amber" | "green" | "blue"; tone: Tone; text: string; label: string }> = {
      alerte_rouge: { tint: "danger", tone: "red", text: "text-danger-600 dark:text-danger-400", label: m.situational.level_alerte_rouge },
      vigilance: { tint: "amber", tone: "amber", text: "text-amber-700 dark:text-amber-400", label: m.situational.level_vigilance },
      surveillance: { tint: "blue", tone: "blue", text: "text-blue-700 dark:text-blue-400", label: m.situational.level_surveillance },
      calme: { tint: "green", tone: "green", text: "text-emerald-700 dark:text-emerald-400", label: m.situational.level_calme },
    };
    const meta = levelMap[situational.niveauGlobal];
    const nHot = situational.pointsChauds.length;
    const context = [
      nHot > 0 ? tpl(si.hotspots, { n: nHot }) : "",
      tpl(m.situational.ongoing_incidents, { n: situational.totalIncidents }),
    ].filter(Boolean).join(" · ");
    return { score: situational.scoreGlobal, context, ...meta } as const;
  }, [situational, m, si]);

  // Chaque chiffre vient de l'API (incidents, unités, hôpitaux déclarés) ;
  // sans source, « — ». Pas de variation « +N · 24h » : rien ne la mesure.
  const bedsSub = [
    fieldHosps.length > 0 ? tpl(si.beds_field, { n: fmtInt(bedsField) }) : "",
    unreported > 0 ? tpl(t.kpi_beds_unreported, { n: unreported }) : "",
  ].filter(Boolean).join(" · ");
  /**
   * Valeur d'un chiffre clé suivie de sa précision, écrite DESSOUS : à cinq
   * tuiles de front il ne reste pas la place de l'écrire à côté du nombre, et
   * une précision coupée (« dont 58 e… ») ne renseigne personne.
   */
  const withDetail = (value: string, detail: string, tone = "text-fg-3"): ReactNode =>
    detail ? (
      <>
        {value}
        <span className={cn("mt-1 block whitespace-normal text-[11px] font-medium leading-tight", tone)}>{detail}</span>
      </>
    ) : value;

  // Moyens : les unités du registre selon leur disponibilité.
  const chartMoyens: ChartDatum[] = units.length === 0 ? [] : [
    { label: t.u_deployed, value: deployedUnits.length, couleur: SERIE.accent },
    { label: t.u_ready, value: units.filter((u) => u.dispo === "ready").length, couleur: SERIE.nominal },
    { label: t.u_standby, value: units.filter((u) => u.dispo === "standby").length, couleur: SERIE.info },
  ].filter((d) => d.value > 0);

  // ===== Bilan humain · un seul useMemo via le helper source unique (derive.ts)
  const { casualtiesByType, topImpactIncidents, semKpis } = useMemo(() => {
    const { byType, topImpact, kpis: k } = aggregateCasualties(incidents, dashStats);
    return {
      casualtiesByType: byType,
      topImpactIncidents: topImpact.map((x) => ({ i: x.incident, impact: x.impact })),
      semKpis: k,
    };
  }, [incidents, dashStats]);

  const titleOf: Record<TileId, string> = {
    evolution: t.dash_evolution,
    casualties: m.orsec.casualties,
    moyens: t.chart_moyens,
    hospitals: t.dash_hosp,
    severity: m.analytics.severity_dist,
    feed: t.feed,
    incidents: t.dash_incidents,
  };

  /**
   * Corps d'une tuile. `detail` = rendu dans la modale agrandie : même donnée,
   * mais PLUS d'information — graphique à l'aise + table des valeurs exactes
   * pour les vues agrégées (un lecteur d'écran lit la table, pas le SVG).
   */
  const body = (id: TileId, detail = false): ReactNode => {
    switch (id) {
      case "evolution": {
        if (!dashStats) return <Empty label={m.operations.mosaic.loading} />;
        // Les incidents sans date (déclarés avant qu'on la note) ne sont pas
        // dans la série : on le dit plutôt que de les placer à un jour inventé.
        const undated = dashStats.undated > 0 ? (
          <p className="shrink-0 text-xs text-fg-3">{tpl(t.dash_undated, { n: dashStats.undated })}</p>
        ) : null;
        const chart = (
          <LineAreaChart bare titre={t.dash_evolution} data={dashStats.evolution} labelOpened={t.dash_opened} labelClosed={t.dash_closed} />
        );
        if (!detail) {
          return undated ? (
            <div className="flex h-full min-h-0 flex-col gap-1">
              <div className="min-h-0 flex-1">{chart}</div>
              {undated}
            </div>
          ) : chart;
        }
        return (
          <div className="flex flex-col gap-3">
            <div className="h-[38dvh] min-h-[220px]">{chart}</div>
            {undated}
            <DetailTable
              caption={t.dash_evolution}
              cols={[si.col_day, t.dash_opened, t.dash_closed]}
              rows={dashStats.evolution.map((p) => [p.d, String(p.opened), String(p.closed)])}
            />
          </div>
        );
      }
      case "casualties": {
        return (
          <div className="flex h-full min-h-0 w-full flex-col gap-3">
            {/* ==== Dimensions systématiques · Décès · Contaminés · Infectés · Blessés · Disparus · Secourus (+ Exposés si > 0) ==== */}
            <dl className="grid shrink-0 grid-cols-3 gap-1.5 lg:grid-cols-6">
              {semKpis.map((k) => (
                <div key={k.key} className="flex min-w-0 flex-col-reverse rounded-lg bg-surface-2 px-2 py-1.5 text-center">
                  <dt className="truncate text-[11px] leading-tight text-fg-2" title={dimLabels[k.key]}>{dimLabels[k.key]}</dt>
                  {/* Seuls les décès portent le rouge ; un zéro se lit en retrait. */}
                  <dd className={cn("text-xl font-semibold leading-tight tabular-nums", k.value === 0 ? "text-fg-3" : k.key === "dead" ? "text-danger-600 dark:text-danger-400" : "text-fg")}>
                    {fmtInt(k.value)}
                  </dd>
                </div>
              ))}
            </dl>

            {/* ==== Répartition par catégorie + incidents les plus lourds (2 colonnes) ==== */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2">
              {/* Colonne gauche · répartition par type (défile) */}
              <section className="flex min-h-0 flex-col gap-1.5">
                <div className="flex min-h-[24px] items-center justify-between gap-2">
                  <h3 className={SUBHEAD}>{t.dash_by_type}</h3>
                  {filterType && (
                    <button type="button" onClick={() => setFilterType(null)} className="text-xs font-medium text-accent underline-offset-2 hover:underline">
                      {m.operations.mosaic.clear_filters}
                    </button>
                  )}
                </div>
                <ul className={LIST}>
                  {casualtiesByType.length === 0 ? (
                    <li className="flex h-full items-center justify-center text-xs text-fg-3">{si.no_toll}</li>
                  ) : casualtiesByType.map((r) => {
                    const active = filterType === r.type;
                    const { main, secondary } = semanticChipsForType(r);
                    const chips = main ? [main, ...secondary] : secondary;
                    return (
                      <li key={r.type}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilterType(active ? null : r.type)}
                          className={cn(ROW_BTN, "flex-col items-stretch gap-1", active && "border-accent bg-accent-fill/15")}
                        >
                          {/* Ligne 1 · type + total des victimes */}
                          <span className="flex w-full items-center gap-2">
                            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: incidentColor(r.type) }} />
                            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">{typeLabel(r.type, incidentTypes, lang)}</span>
                            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-fg" title={tpl(si.total_victims, { n: r.total })}>
                              <span aria-hidden>{fmtInt(r.total)}</span>
                              <span className="sr-only">{tpl(si.total_victims, { n: r.total })}</span>
                            </span>
                          </span>
                          {/* Ligne 2 · détail par dimension (contaminés, exposés…) */}
                          {chips.length > 0 && (
                            <span className="flex w-full flex-wrap gap-x-3 gap-y-0.5 ps-4 text-xs text-fg-2">
                              {chips.map((ch) => (
                                <span key={ch.label}>
                                  {casualtyLabelOf(ch.label, dimLabels)} <span className="font-medium tabular-nums text-fg">{fmtInt(ch.v)}</span>
                                </span>
                              ))}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Colonne droite · incidents au bilan le plus lourd (défile) */}
              <section className="flex min-h-0 flex-col gap-1.5">
                <div className="flex min-h-[24px] items-center">
                  <h3 className={SUBHEAD}>{si.top_impact}</h3>
                </div>
                <ol className={LIST}>
                  {topImpactIncidents.length === 0 ? (
                    <li className="flex h-full items-center justify-center text-xs text-fg-3">{si.no_toll}</li>
                  ) : topImpactIncidents.map(({ i: inc, impact }, idx) => {
                    const sev = sevBadge(inc.sev, t);
                    return (
                      <li key={inc.id}>
                        <button type="button" onClick={() => setSelIncident(inc)} className={cn(ROW_BTN, "group items-center gap-2")}>
                          <span aria-hidden className="w-4 shrink-0 text-center text-xs tabular-nums text-fg-3">{idx + 1}</span>
                          <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", SEV_DOT[inc.sev])} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-fg">{inc.titre}</span>
                            <span className="block truncate text-xs text-fg-2">{sev.label} · {inc.region}</span>
                          </span>
                          {/* Le total se lit d'abord : encre inversée, la seule de la tuile. */}
                          <span className="shrink-0 rounded-md bg-fg px-1.5 py-0.5 text-xs font-semibold tabular-nums text-app" title={tpl(si.total_victims, { n: impact })}>
                            <span aria-hidden>{fmtInt(impact)}</span>
                            <span className="sr-only">{tpl(si.total_victims, { n: impact })}</span>
                          </span>
                          <Icon path={UI_ICONS.chevronRight} size={12} className="shrink-0 text-fg-3 transition-colors group-hover:text-fg rtl:rotate-180" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          </div>
        );
      }
      case "moyens": {
        if (chartMoyens.length === 0) return <Empty label={t.dash_moyens_empty} />;
        const chart = <DonutChart compact bare titre={t.chart_moyens} data={chartMoyens} />;
        if (!detail) return chart;
        const total = chartMoyens.reduce((a, d) => a + d.value, 0);
        return (
          <div className="flex flex-col gap-4">
            {/* Largeur bornée : sur une modale de 1 100 px, l'anneau et sa légende se perdraient de vue. */}
            <div className="mx-auto w-full max-w-lg py-2">{chart}</div>
            <DetailTable
              caption={t.chart_moyens}
              cols={[si.col_state, si.col_count, si.col_share]}
              rows={chartMoyens.map((d) => [d.label, String(d.value), tpl(si.pct, { n: Math.round((d.value / Math.max(1, total)) * 100) })])}
              swatches={chartMoyens.map((d) => d.couleur)}
            />
          </div>
        );
      }
      case "hospitals":
        return dashStats ? (
          // Réseau militaire en tête, puis le civil trié par saturation
          // décroissante (tri effectué par l'API) — la liste défile. En mode
          // agrandi, la ville suit le nom.
          <ul className="flex flex-col gap-3">
            {dashStats.hospitals.map((h) => (
              // Le nom sur sa ligne, la jauge dessous : tous commencent par
              // « Hôpital Militaire », et coupés à une demi-largeur ils ne se
              // distinguaient plus.
              <li key={h.id} className="min-w-0">
                <div className="flex items-center gap-2">
                  <HealthGlyph kind={(h.kind ?? "civ") as HospitalKind} size={15} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-fg" title={`${h.nom} · ${h.ville}`}>
                    {detail ? `${h.nom} · ${h.ville}` : h.nom}
                  </span>
                  {h.occPct === null ? (
                    // Aucune déclaration : ni barre ni pourcentage, un libellé.
                    <span className="shrink-0 text-xs italic text-fg-3">{t.hosp_not_reported}</span>
                  ) : (
                    <span className="shrink-0 font-mono text-xs tabular-nums text-fg-2">{tpl(si.pct, { n: h.occPct })}</span>
                  )}
                </div>
                {h.occPct !== null && (
                  <div className="mt-1.5">
                    <ProgressBar value={h.occPct} fill={occBarClass(h.occPct)} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <Empty label={m.operations.mosaic.loading} />;
      case "severity": {
        if (!dashStats) return <Empty label={m.operations.mosaic.loading} />;
        const data: ChartDatum[] = [
          { label: t.sev_high, value: dashStats.severity.high, couleur: SERIE.critique },
          { label: t.sev_med, value: dashStats.severity.medium, couleur: SERIE.tendu },
          { label: t.sev_low, value: dashStats.severity.low, couleur: SERIE.neutre },
        ];
        const chart = <ChartCard bare titre={m.analytics.severity_dist} type="bars" data={data} />;
        if (!detail) return chart;
        const total = data.reduce((a, d) => a + d.value, 0);
        return (
          <div className="flex flex-col gap-4">
            <div>{chart}</div>
            <DetailTable
              caption={m.analytics.severity_dist}
              cols={[t.col_sev, si.col_count, si.col_share]}
              rows={data.map((d) => [d.label, String(d.value), tpl(si.pct, { n: Math.round((d.value / Math.max(1, total)) * 100) })])}
              swatches={data.map((d) => d.couleur)}
            />
          </div>
        );
      }
      case "feed":
        return feed.length === 0 ? (
          <Empty label={t.idash_timeline_none} />
        ) : (
          <ol className="flex flex-col">
            {feed.map((f, i) => (
              <li key={`${f.time}-${i}`} className="flex items-center gap-2.5 border-b border-line py-1.5 last:border-b-0">
                <span className="w-10 shrink-0 font-mono text-xs tabular-nums text-fg-3">{f.time}</span>
                <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${f.c}`} />
                <span className={cn("min-w-0 flex-1 text-[13px] text-fg", !detail && "truncate")} title={detail ? undefined : f.txt}>{f.txt}</span>
              </li>
            ))}
          </ol>
        );
      case "incidents":
        return (
          <IncidentsPanel
            incidents={incidents}
            types={incidentTypes}
            lang={lang}
            t={t}
            onOpen={(i) => setSelIncident(i)}
            filterType={filterType}
            onFilterChange={setFilterType}
          />
        );
    }
  };

  const today = useMemo(() => new Date(), []);
  const expand = (id: TileId) => <ExpandButton label={tpl(si.expand_named, { title: titleOf[id] })} hint={t.dash_expand} onClick={() => setExpanded(id)} />;
  const tile = (id: TileId, className = "") => (
    <Panel title={titleOf[id]} actions={expand(id)} className={cn("min-h-0", className)}>
      {/* Le panneau garde sa hauteur de rangée : c'est son corps qui défile. */}
      <div className="h-full min-h-0 overflow-y-auto overscroll-contain">{body(id)}</div>
    </Panel>
  );

  return (
    // La page remplit l'écran quand il est assez haut (mur d'images) ; en
    // dessous, les rangées gardent une hauteur lisible et c'est `<main>` qui défile.
    <div className="flex flex-col gap-4 animate-fade-in lg:shrink-0 lg:grow">
      {/* 1. Chiffres clés */}
      <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label={t.kpi_inc} value={fmtInt(activeInc)} icon={KPI_ICONS.incidents} tint="gray" />
        <StatTile
          label={t.kpi_pers}
          value={units.length > 0 ? withDetail(fmtInt(effDeployed), tpl(si.of_total, { n: fmtInt(effTotal) })) : "—"}
          icon={KPI_ICONS.personnel}
          tint="gray"
        />
        <StatTile
          label={t.kpi_beds}
          value={hasBeds ? withDetail(fmtInt(bedsFixed + bedsField), bedsSub) : withDetail("—", t.hosp_not_reported)}
          icon={KPI_ICONS.beds}
          tint="green"
        />
        <StatTile
          label={t.kpi_units}
          value={units.length > 0 ? withDetail(fmtInt(units.length), tpl(si.units_deployed, { n: deployedUnits.length })) : fmtInt(units.length)}
          icon={KPI_ICONS.units}
          tint="gray"
        />
        <div className="col-span-2 grid lg:col-span-1">
          {kpiSA ? (
            <StatTile
              label={t.dash_tab_ai}
              value={withDetail(tpl(si.score_short, { n: kpiSA.score }), kpiSA.label, kpiSA.text)}
              icon={UI_ICONS.sparkles}
              tint={kpiSA.tint}
            />
          ) : (
            <StatTile label={t.dash_tab_ai} value={withDetail("—", t.sa_init)} icon={UI_ICONS.sparkles} tint="gray" />
          )}
        </div>
      </div>

      {/* 2. Barre d'outils : la vue à gauche, la date de la situation à droite */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <Segmented<"ops" | "ia">
          label={t.nav_dash}
          value={view}
          onChange={setView}
          options={[
            { value: "ops", label: t.dash_tab_ops },
            { value: "ia", label: t.dash_tab_ai },
          ]}
        />
        <time dateTime={today.toISOString().slice(0, 10)} className="text-xs tabular-nums text-fg-3">
          {tpl(si.as_of, { date: today.toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { day: "2-digit", month: "long", year: "numeric" }) })}
        </time>
      </div>

      {/* 3. Contenu */}
      {view === "ia" ? (
        <Panel
          title={t.dash_ai_title}
          subtitle={kpiSA ? `${kpiSA.label} · ${kpiSA.context}` : undefined}
          // Sur téléphone, le score est déjà dans la tuile au-dessus : la place revient au titre.
          actions={kpiSA ? <span className="max-sm:hidden"><Pill tone={kpiSA.tone} label={tpl(si.score, { n: kpiSA.score })} /></span> : undefined}
        >
          <SituationalAwarenessPanel bare />
        </Panel>
      ) : (
        /* Grille des tuiles :
           - téléphone : 1 colonne, hauteurs naturelles ;
           - tablette (md) : 2 colonnes ;
           - bureau (lg) : 3 colonnes × 3 rangées, chacune avec une hauteur
             plancher — R1 bilan humain (2) + moyens (1) ; R2 évolution,
             hôpitaux, gravité ; R3 fil (1) + incidents (2). La grille part
             d'une base nulle et d'une hauteur minimale égale à la somme des
             planchers et des deux gouttières : laissée à sa hauteur naturelle,
             une rangée en `fr` s'étirerait à la taille de sa plus longue liste
             au lieu de la faire défiler. */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:min-h-[1062px] lg:flex-[1_1_0px] lg:grid-cols-3 lg:grid-rows-[minmax(340px,1fr)_minmax(250px,1fr)_minmax(440px,1.3fr)]">
          {tile("casualties", "md:col-span-2")}
          {tile("moyens", "md:col-span-2 lg:col-span-1")}
          {tile("evolution", "max-lg:h-[280px]")}
          {tile("hospitals", "max-lg:h-[320px]")}
          {tile("severity")}
          {tile("feed", "max-lg:h-[320px]")}
          {tile("incidents", "max-lg:h-[680px] md:col-span-2")}
        </div>
      )}

      {/* Tuile agrandie : même donnée, PLUS de détail (graphique à l'aise +
          table des valeurs). `dvh` et non `vh` pour la barre d'adresse mobile. */}
      <Modal open={expanded !== null} size={expanded && FULL_HEIGHT.has(expanded) ? "2xl" : "xl"} title={expanded ? titleOf[expanded] : ""} onClose={() => setExpanded(null)}>
        <div className={cn("overflow-y-auto", expanded && FULL_HEIGHT.has(expanded) ? "h-[65dvh] sm:h-[72dvh] lg:h-[80dvh]" : "max-h-[65dvh] sm:max-h-[72dvh] lg:max-h-[80dvh]")}>
          {expanded && body(expanded, true)}
        </div>
      </Modal>

      {/* Modale détail d'incident (clic sur une ligne / une catégorie) */}
      <IncidentDetailModal
        open={selIncident !== null}
        incident={selIncident}
        onClose={() => setSelIncident(null)}
      />
    </div>
  );
}

/**
 * Tuiles dont le corps défile par colonnes : agrandies, il leur faut une hauteur
 * fixe. Les autres (graphique + table) prennent la hauteur de leur contenu, sans
 * laisser un grand vide sous trois lignes de valeurs.
 */
const FULL_HEIGHT: ReadonlySet<TileId> = new Set<TileId>(["casualties", "incidents"]);
const SUBHEAD = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";
/** Liste défilante d'une colonne de tuile ; le rembourrage laisse voir l'anneau de focus. */
const LIST = "flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-0.5 pe-1";
/** Ligne cliquable d'une liste de tuile. */
const ROW_BTN = "flex w-full rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-start transition-colors hover:border-line-strong hover:bg-surface-3";
/** Pastille de gravité : doublée du libellé écrit sur la même ligne. */
const SEV_DOT: Record<Incident["sev"], string> = { high: "bg-danger-500", medium: "bg-amber-500", low: "bg-line-strong" };

function Empty({ label }: { label: string }) {
  return (
    <div role="status" className="flex h-full min-h-[96px] items-center justify-center text-center text-xs text-fg-3">
      {label}
    </div>
  );
}

/**
 * Table des valeurs exactes affichée sous le graphique agrandi. C'est le
 * complément d'accessibilité du SVG : lisible au lecteur d'écran, copiable,
 * sans ambiguïté d'échelle. `swatches` ajoute la pastille couleur de la série.
 */
function DetailTable({ caption, cols, rows, swatches }: { caption: string; cols: string[]; rows: string[][]; swatches?: string[] }) {
  return (
    <div className="max-h-56 shrink-0 overflow-y-auto rounded-lg border border-line">
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            {cols.map((c, i) => (
              <th key={i} scope="col" className={cn("px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-fg-2", i === 0 ? "text-start" : "text-end")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-t border-line">
              {r.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className="px-3 py-1.5 text-start font-normal text-fg">
                    {swatches ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: swatches[ri] }} />
                        {cell}
                      </span>
                    ) : cell}
                  </th>
                ) : (
                  <td key={ci} className="px-3 py-1.5 text-end font-mono tabular-nums text-fg-2">{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bouton « Agrandir » d'une tuile : cible tactile de 44 px, nom complet pour les lecteurs d'écran. */
function ExpandButton({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      aria-label={label}
      className="cible-tactile -me-1.5 inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
    >
      <Icon path={UI_ICONS.expand} size={14} strokeWidth={2} />
    </button>
  );
}
