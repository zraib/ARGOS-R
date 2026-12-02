"use client";

import { useEffect, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { FLOOD_SEVERITY_COLOR } from "@/lib/map/palette";
import { FLOOD_COLOR_REF_M, FLOOD_DEEP_RGB, FLOOD_SHALLOW_RGB } from "@/lib/flood/frames";
import { scenarioOf, type FloodSource } from "@/lib/flood/hydro";
import { frameAt } from "@/lib/sim/spread";
import { FLOOD_DEFAULT_PARAMS } from "@/lib/store/slices/flood";
import type { FloodGauge, FloodSeverity, FloodTrend, FloodUnit } from "@/lib/types";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { mayRead } from "@/lib/permissions";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Chiffre, Encart, Impacts, Lecteur, Methode, PointDepart, Reglage, fixe, lbl, nombre } from "@/components/map/parts/simui";

// ============================================================================
// Panneau « Crues » de la carte (ADR 0010) — deux vues, volontairement
// séparées par un sélecteur :
//   1. les PRÉVISIONS servies par l'API — GloFAS (Copernicus) par Open-Meteo
//      sans clé, Google Flood Hub dès qu'une clé est posée : jauges du pays,
//      gravité, tendance, pic, seuils, prévision et cartes d'inondation ;
//   2. le SIMULATEUR d'inondation, calculé ici même sur le relief : une
//      source (rivière, lac, barrage), un débit ou un volume, un horizon —
//      et l'eau qui se propage sur la carte, en temps simulé, avec l'heure
//      à laquelle elle atteint hôpitaux, unités, abris et villes.
// Une prévision est une information ; une simulation est une hypothèse. Les
// mélanger dans une même colonne ferait lire l'une pour l'autre.
// ============================================================================

export type FloodView = "feed" | "sim";

/** La pastille de gravité : toujours à côté de son libellé, jamais seule. */
function Gravite({ severity, className = "" }: { severity: FloodSeverity; className?: string }) {
  return <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-inset ring-fg/20 ${className}`} style={{ background: FLOOD_SEVERITY_COLOR[severity] }} />;
}

export function FloodPanel({ defaultView = "feed" }: { defaultView?: FloodView }) {
  const t = useDict();
  const c = useModules().carte;
  const f = useFormat();
  /** « 14 sept., 06:00 » — l'heure d'émission d'un statut, dans la langue de l'écran. */
  const quand = (iso: string | null) => (iso ? f.dayTime(iso) : "—");
  const status = useArgos((s) => s.floodStatus);
  const gauges = useArgos((s) => s.floodGauges);
  const gaugesOn = useArgos((s) => s.floodGaugesOn);
  const busy = useArgos((s) => s.floodBusy);
  const sel = useArgos((s) => s.floodSel);
  const forecast = useArgos((s) => s.floodForecast);
  const polygons = useArgos((s) => s.floodPolygons);
  const mapsOn = useArgos((s) => s.floodMapsOn);
  const seed = useArgos((s) => s.floodSeed);
  const arming = useArgos((s) => s.floodArming);
  const params = useArgos((s) => s.floodParams);
  const run = useArgos((s) => s.floodSim);
  // Relu à chaque nouvelle image : la course est mutable, le magasin ne signale que son compte d'images.
  useArgos((s) => s.floodFrames);
  const partial = useArgos((s) => s.floodPartial);
  const simBusy = useArgos((s) => s.floodSimBusy);
  const simError = useArgos((s) => s.floodSimError);
  const progress = useArgos((s) => s.floodProgress);
  const playing = useArgos((s) => s.floodPlaying);
  const loadFloodGauges = useArgos((s) => s.loadFloodGauges);
  const toggleFloodGauges = useArgos((s) => s.toggleFloodGauges);
  const selectFloodGauge = useArgos((s) => s.selectFloodGauge);
  const toggleFloodMaps = useArgos((s) => s.toggleFloodMaps);
  const setFloodArming = useArgos((s) => s.setFloodArming);
  const setFloodSeed = useArgos((s) => s.setFloodSeed);
  const setFloodParams = useArgos((s) => s.setFloodParams);
  const runFloodSim = useArgos((s) => s.runFloodSim);
  const clearFloodSim = useArgos((s) => s.clearFloodSim);
  const setFloodProgress = useArgos((s) => s.setFloodProgress);
  const setFloodPlaying = useArgos((s) => s.setFloodPlaying);
  const setMapCenter = useArgos((s) => s.setMapCenter);

  // Les prévisions sont servies avec la météo, sous `seismic:view`. Sans
  // elle, le panneau se réduit au simulateur, calculé sur le poste.
  const previsions = useArgos((s) => mayRead(s.permissions, "seismic:view"));
  const [vueChoisie, setView] = useState<FloodView>(defaultView);
  const view: FloodView = previsions ? vueChoisie : "sim";
  const corps = useRef<HTMLDivElement>(null);

  // Le statut du flux se lit dès l'ouverture : il dit quel fournisseur sert.
  useEffect(() => {
    if (previsions && !status) void loadFloodGauges();
  }, [previsions, status, loadFloodGauges]);

  // Une jauge cliquée SUR LA CARTE ouvre sa fiche : elle vit dans les prévisions.
  // Seul un CHANGEMENT de jauge bascule la vue — une jauge restée choisie d'une
  // visite précédente ne détourne pas le simulateur qu'on vient d'ouvrir.
  const selVue = useRef(sel);
  useEffect(() => {
    if (sel && sel !== selVue.current) setView("feed");
    selVue.current = sel;
  }, [sel]);

  // Une course lancée place ses résultats en tête du simulateur : on y remonte.
  const enCourse = run !== null;
  useEffect(() => {
    if (enCourse) corps.current?.scrollTo({ top: 0 });
  }, [enCourse]);

  const sevLabel: Record<FloodSeverity, string> = {
    extreme: t.flood_sev_extreme,
    severe: t.flood_sev_severe,
    above_normal: t.flood_sev_above,
    no_flooding: t.flood_sev_none,
    unknown: t.flood_sev_unknown,
  };
  const trendLabel: Record<FloodTrend, string> = { rise: t.flood_trend_rise, fall: t.flood_trend_fall, no_change: t.flood_trend_flat, unknown: "" };
  const jauge = gauges.find((g) => g.gaugeId === sel) ?? null;
  const unite = (u: FloodUnit) => (u === "m3/s" ? "m³/s" : u === "m" ? "m" : "");
  /** « 1 240 m³/s » — une valeur et son unité, tenues ensemble par une espace insécable. */
  const mesure = (v: number, u: FloodUnit) => `${nombre(v)}\u00a0${unite(u)}`.trim();
  /** Le pic prévu d'une jauge, dans l'unité de ses seuils (débit GloFAS quand ils manquent encore). */
  const pic = (g: FloodGauge) => (g.peak === null ? "" : mesure(g.peak, g.thresholds?.unit ?? "m3/s"));
  const ouvrir = (g: FloodGauge) => {
    void selectFloodGauge(g.gaugeId);
    setMapCenter(g.ll, 11, g.siteName);
  };

  // Le scénario et ses chiffres dérivés se lisent avant de lancer : volume
  // d'une crue, débit d'un déversement, pointe et vidange d'une rupture.
  const scenario = scenarioOf(params);
  const derive =
    params.source === "river"
      ? tpl(t.flood_derived_volume, { v: fixe(scenario.volumeM3 / 1e6, 1) })
      : params.source === "lake"
        ? tpl(t.flood_derived_q, { q: nombre(scenario.peakQ) })
        : tpl(t.flood_derived_dam, { q: nombre(scenario.peakQ), d: fixe(scenario.durationS / 3600, 1) });

  // L'instant lu : son image et ses chiffres.
  const image = run ? run.frames[frameAt(run, progress).k] : null;
  const tSim = run ? progress * run.horizonS : 0;

  const sources: readonly { value: FloodSource; label: string }[] = [
    { value: "river", label: t.flood_src_river },
    { value: "lake", label: t.flood_src_lake },
    { value: "dam", label: t.flood_src_dam },
  ];

  return (
    <>
      {previsions && (
        <div className="shrink-0 border-b border-line px-3 py-2">
          <Segmented
            label={c.flood_views}
            value={view}
            onChange={setView}
            options={[
              { value: "feed", label: c.flood_view_feed, count: gauges.length || undefined },
              { value: "sim", label: c.flood_view_sim },
            ]}
          />
        </div>
      )}

      {view === "feed" ? (
        <PanelBody>
          {/* ------------------------------------------------ prévisions du courtier */}
          <PanelSection
            title={t.flood_feed}
            action={
              <button
                type="button"
                onClick={() => void loadFloodGauges()}
                disabled={busy}
                aria-label={t.flood_feed_refresh}
                title={t.flood_feed_refresh}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40 lg:h-7 lg:w-7"
              >
                <Icon path={UI_ICONS.refresh} size={14} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
              </button>
            }
          >
            {status && <p className="-mt-1 text-[11.5px] text-fg-3">{status.provider === "google-flood-hub" ? t.flood_provider_google : t.flood_provider_om}</p>}
            {/* Le flux ne répond pas : sans rien à montrer, on le dit sans alarmer
                (le serveur réessaie) ; avec un dernier relevé, on date ce qu'on montre. */}
            {status?.degraded && gauges.length === 0 && <Encart tone="warn">{t.flood_feed_down}</Encart>}
            {status?.degraded && gauges.length > 0 && <Encart tone="danger">{tpl(t.flood_feed_degraded, { at: quand(status.fetchedAt) })}</Encart>}

            <SwitchRow label={t.flood_show_gauges} hint={f.n(gauges.length)} on={gaugesOn} onToggle={toggleFloodGauges} />

            {status && !status.degraded && gauges.length === 0 && !busy && <EmptyState label={t.flood_no_gauges} />}
            {busy && gauges.length === 0 && (
              <p role="status" className="text-[12px] text-fg-3">
                {t.flood_loading}
              </p>
            )}

            {gauges.length > 0 && (
              <ul className={`flex max-h-52 flex-col divide-y divide-line overflow-y-auto overscroll-contain ${MAP_WELL}`}>
                {gauges.map((g) => (
                  <li key={g.gaugeId}>
                    <button
                      type="button"
                      onClick={() => ouvrir(g)}
                      aria-pressed={g.gaugeId === sel}
                      className={`flex min-h-11 w-full items-center gap-2.5 px-2.5 py-1.5 text-start transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2 ${
                        // La jauge ouverte se marque d'un filet d'accent au bord de départ, pas de la seule teinte.
                        g.gaugeId === sel ? "bg-accent-fill/15 shadow-[inset_3px_0_0_rgb(var(--accent))] rtl:shadow-[inset_-3px_0_0_rgb(var(--accent))]" : ""
                      }`}
                    >
                      <Gravite severity={g.severity} />
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block truncate text-[13px] font-semibold text-fg">{g.siteName}</span>
                        <span className="block truncate text-[11.5px] text-fg-3">
                          {g.river && (
                            <>
                              <bdi>{g.river}</bdi>
                              {" · "}
                            </>
                          )}
                          {sevLabel[g.severity]}
                          {g.trend !== "unknown" ? ` · ${trendLabel[g.trend]}` : ""}
                          {g.peak !== null ? ` · ${pic(g)}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>

          {jauge && (
            <section aria-label={jauge.siteName} className="flex flex-col gap-2.5 rounded-xl border border-line-strong p-3">
              <div className="flex items-start gap-2">
                <Gravite severity={jauge.severity} className="mt-1.5" />
                <div className="min-w-0 flex-1">
                  <h3 dir="auto" className="truncate text-[13px] font-semibold text-fg">{jauge.siteName}</h3>
                  <p className="text-[12px] text-fg-2">
                    {sevLabel[jauge.severity]}
                    {jauge.trend !== "unknown" ? ` · ${trendLabel[jauge.trend]}` : ""}
                    {jauge.qualityVerified ? "" : ` · ${c.flood_unverified}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void selectFloodGauge(null)}
                  aria-label={t.flood_gauge_close}
                  title={t.flood_gauge_close}
                  className="-me-1.5 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:h-7 lg:w-7"
                >
                  <Icon path={UI_ICONS.close} size={14} strokeWidth={2} />
                </button>
              </div>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px]">
                <dt className="text-fg-3">{t.flood_issued}</dt>
                <dd className="text-end tabular-nums text-fg">{quand(jauge.issuedTime)}</dd>
                {jauge.peak !== null && (
                  <>
                    <dt className="text-fg-3">{t.flood_peak}</dt>
                    <dd className="text-end font-semibold tabular-nums text-fg">{pic(jauge)}</dd>
                  </>
                )}
                {jauge.thresholds && (
                  <>
                    <dt className="text-fg-3">{t.flood_warning}</dt>
                    <dd className="text-end tabular-nums text-fg">{mesure(jauge.thresholds.warning, jauge.thresholds.unit)}</dd>
                    <dt className="text-fg-3">{t.flood_danger}</dt>
                    <dd className="text-end tabular-nums text-fg">{mesure(jauge.thresholds.danger, jauge.thresholds.unit)}</dd>
                    {jauge.thresholds.extreme !== undefined && (
                      <>
                        <dt className="text-fg-3">{t.flood_extreme}</dt>
                        <dd className="text-end tabular-nums text-fg">{mesure(jauge.thresholds.extreme, jauge.thresholds.unit)}</dd>
                      </>
                    )}
                  </>
                )}
              </dl>
              <div className="flex flex-col gap-1">
                <h4 className="surtitre">{t.flood_forecast}</h4>
                {forecast && forecast.points.length > 0 ? (
                  <ul className={`max-h-36 divide-y divide-line overflow-y-auto overscroll-contain ${MAP_WELL}`}>
                    {forecast.points.slice(0, 12).map((pt) => {
                      const th = forecast.thresholds;
                      // Le seuil franchi : une pastille ET son nom — la valeur reste en texte lisible.
                      const franchi: FloodSeverity | null = th
                        ? th.extreme !== undefined && pt.value >= th.extreme
                          ? "extreme"
                          : pt.value >= th.danger
                            ? "severe"
                            : pt.value >= th.warning
                              ? "above_normal"
                              : null
                        : null;
                      return (
                        <li key={pt.start} className="flex items-center gap-2 px-2.5 py-1 text-[12px]">
                          <span className="tabular-nums text-fg-3">{quand(pt.start)}</span>
                          <span className="ms-auto flex items-center gap-1.5">
                            {franchi && (
                              <>
                                <Gravite severity={franchi} />
                                <span className="sr-only">{sevLabel[franchi]}</span>
                              </>
                            )}
                            <span className={`tabular-nums text-fg ${franchi ? "font-semibold" : ""}`} title={franchi ? sevLabel[franchi] : undefined}>
                              {`${fixe(pt.value, 2)}\u00a0${unite(forecast.unit)}`.trim()}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[12px] text-fg-3">{t.flood_forecast_none}</p>
                )}
              </div>
              {jauge.inundationMaps.length > 0 ? (
                <SwitchRow label={t.flood_maps} hint={tpl(c.impacts_count, { n: f.n(polygons.length), total: f.n(jauge.inundationMaps.length) })} on={mapsOn} onToggle={toggleFloodMaps} />
              ) : (
                <p className="text-[12px] text-fg-3">{t.flood_maps_none}</p>
              )}
              {/* La jauge devient le point de départ d'une crue de rivière, au débit de danger connu — sinon au pic prévu. */}
              <button
                type="button"
                className="btn-secondaire min-h-11 w-full text-[13px] lg:min-h-9"
                onClick={() => {
                  const q = jauge.thresholds?.unit === "m3/s" ? jauge.thresholds.danger : (jauge.peak ?? 0);
                  setFloodParams({ source: "river", peakQ: Math.max(100, Math.round(q || FLOOD_DEFAULT_PARAMS.peakQ)) });
                  setFloodSeed(jauge.ll);
                  setView("sim");
                }}
              >
                {t.flood_use_gauge}
              </button>
            </section>
          )}

          {status && <p className="text-[11px] leading-snug text-fg-3">{status.provider === "google-flood-hub" ? t.flood_attribution_google : t.flood_attribution_om}</p>}
        </PanelBody>
      ) : (
        <>
          <PanelBody bodyRef={corps}>
            {/* ------------------------------------------------ résultats */}
            {run && image && (
              <PanelSection title={c.sec_results}>
                <Lecteur
                  run={run}
                  progress={progress}
                  playing={playing}
                  onToggle={() => setFloodPlaying(!playing)}
                  onSeek={(p) => {
                    setFloodPlaying(false);
                    setFloodProgress(p);
                  }}
                />
                <dl className="grid grid-cols-2 gap-1.5">
                  <Chiffre fort label={t.flood_area} value={fixe(image.area, 1)} unit="km²" />
                  <Chiffre fort label={t.flood_depth} value={fixe(image.maxDepth, 1)} unit="m" />
                  <Chiffre label={t.flood_volume_ground} value={fixe(image.volume / 1e6, 2)} unit="hm³" />
                  <Chiffre label={t.flood_volume_in} value={fixe(image.volumeIn / 1e6, 2)} unit="hm³" />
                  {image.volumeOut > 0 && <Chiffre label={t.flood_volume_out} value={fixe(image.volumeOut / 1e6, 2)} unit="hm³" />}
                  <Chiffre label={t.sim_cells} value={f.n(Math.round(run.sim.dx))} unit="m" />
                </dl>
                {/* L'échelle de la lame d'eau, bornée et nommée aux deux bouts. */}
                <div className="flex flex-col gap-1 text-[11.5px] text-fg-2">
                  <span className="font-medium">{t.flood_legend}</span>
                  <span
                    className="h-2 w-full rounded-full ring-1 ring-inset ring-fg/15"
                    style={{ background: `linear-gradient(to right, rgb(${FLOOD_SHALLOW_RGB.join(",")}), rgb(${FLOOD_DEEP_RGB.join(",")}))` }}
                    aria-hidden="true"
                  />
                  {/* Le dégradé va de gauche à droite dans les trois langues : ses deux bornes aussi. */}
                  <span className="flex justify-between gap-2 text-fg-3" dir="ltr">
                    <span dir="auto">{`${fixe(0.1, 1)}\u00a0m · ${t.flood_shallow}`}</span>
                    <span dir="auto">{`${t.flood_deep} · ≥\u00a0${f.n(FLOOD_COLOR_REF_M)}\u00a0m`}</span>
                  </span>
                </div>
                {partial && <Encart tone="warn">{t.sim_partial}</Encart>}
                <Impacts run={run} tSim={tSim} />
              </PanelSection>
            )}

            {/* ------------------------------------------------ scénario */}
            <PanelSection title={c.sec_scenario}>
              <div className={lbl}>{t.flood_src}</div>
              <div role="group" aria-label={t.flood_src} className="flex gap-0.5 rounded-xl border border-line bg-surface-2 p-0.5">
                {sources.map((src) => (
                  <button
                    key={src.value}
                    type="button"
                    onClick={() => setFloodParams({ source: src.value })}
                    aria-pressed={params.source === src.value}
                    className={`min-h-11 flex-1 rounded-[10px] px-2 text-[13px] font-medium transition-colors focus-visible:-outline-offset-2 lg:min-h-8 ${
                      params.source === src.value ? "bg-accent-fill/20 font-semibold text-accent ring-1 ring-inset ring-accent/60" : "text-fg-2 hover:bg-surface-3 hover:text-fg"
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
              <div className={lbl}>{t.sim_seed}</div>
              <PointDepart seed={seed} arming={arming} onArm={() => setFloodArming(!arming)} onSeed={setFloodSeed} />

              {params.source === "river" && (
                <>
                  <Reglage label={t.flood_peak_q} value={params.peakQ} unit="m³/s" min={50} max={30000} step={50} onChange={(v) => setFloodParams({ peakQ: v })} />
                  <Reglage label={t.flood_duration} value={params.durationH} unit="h" min={1} max={48} step={1} onChange={(v) => setFloodParams({ durationH: v })} />
                </>
              )}
              {params.source === "lake" && (
                <>
                  <Reglage label={t.flood_volume} value={params.volumeHm3} unit="hm³" min={1} max={1000} step={1} onChange={(v) => setFloodParams({ volumeHm3: v })} />
                  <Reglage label={t.flood_duration} value={params.durationH} unit="h" min={1} max={48} step={1} onChange={(v) => setFloodParams({ durationH: v })} />
                </>
              )}
              {params.source === "dam" && (
                <>
                  <Reglage label={t.flood_dam_volume} value={params.volumeHm3} unit="hm³" min={1} max={3000} step={1} onChange={(v) => setFloodParams({ volumeHm3: v })} />
                  <Reglage label={t.flood_dam_height} value={params.damHeightM} unit="m" min={5} max={150} step={1} onChange={(v) => setFloodParams({ damHeightM: v })} />
                </>
              )}
              {/* Ce que le scénario donne AVANT de lancer. */}
              <p className={`px-2.5 py-1.5 text-[12.5px] font-semibold tabular-nums text-fg ${MAP_WELL}`}>{derive}</p>
            </PanelSection>

            {/* ------------------------------------------------ calcul */}
            <PanelSection title={c.sec_compute}>
              <Reglage label={t.sim_horizon} value={params.horizonH} unit="h" min={1} max={24} step={1} onChange={(v) => setFloodParams({ horizonH: v })} />
              <label className="flex flex-col gap-1">
                <span className={lbl}>{t.sim_extent}</span>
                <select className={MAP_FIELD} value={params.extentKm} onChange={(e) => setFloodParams({ extentKm: Number(e.target.value) === 50 ? 50 : 25 })}>
                  <option value={25}>{t.sim_extent_25}</option>
                  <option value={50}>{t.sim_extent_50}</option>
                </select>
              </label>
              <Methode>{t.flood_sim_hint}</Methode>
            </PanelSection>
          </PanelBody>

          <PanelFooter>
            {simError ? (
              <div className="basis-full">
                <Encart tone="danger" role="alert">
                  {simError === "seed" ? t.sim_err_seed : simError === "elevation" ? t.sim_err_elevation : t.sim_err_dem}
                </Encart>
              </div>
            ) : (
              !seed && <p className="basis-full text-[12px] text-fg-3">{t.sim_err_seed}</p>
            )}
            <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={() => void runFloodSim()} disabled={simBusy || !seed}>
              <Icon path={simBusy ? UI_ICONS.loading : UI_ICONS.play} size={14} className={simBusy ? "animate-spin motion-reduce:animate-none" : ""} />
              {simBusy ? t.sim_running : t.sim_run}
            </button>
            <button type="button" className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9" onClick={clearFloodSim} disabled={!run && !simBusy}>
              {c.sim_reset}
            </button>
          </PanelFooter>
        </>
      )}
    </>
  );
}
