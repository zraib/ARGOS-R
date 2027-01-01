"use client";

import { useEffect, useMemo, useRef } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Encart, Impacts, Lecteur, Methode, PointDepart, Reglage, lbl } from "@/components/map/parts/simui";
import { Fact, KeepResult, ScenarioLock } from "@/components/simulation/parts";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HAZARD_CLASSES, HAZARD_RGB } from "@/lib/flood/hazard";
import { scenarioOf, type FloodSource } from "@/lib/flood/hydro";
import { SETUP_KEYS, boundsOf, hypothesisKey, resultOf } from "@/lib/flood/result";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { FLOOD_SEVERITY_COLOR } from "@/lib/map/palette";
import { HREF } from "@/lib/nav";
import { mayRead } from "@/lib/permissions";
import { FLOOD_SOURCES } from "@/lib/scenarios";
import { frameAt } from "@/lib/sim/spread";
import { useArgos, useDict, useModules } from "@/lib/store";

// ============================================================================
// Le panneau du simulateur de crue (ADR 0103).
//
// Dans l'ordre du geste : d'où part l'eau (un point, ou une station suivie),
// quelle eau (une crue de rivière, un déversement, une rupture de barrage), ce
// que ces réglages donnent avant tout calcul, la durée à jouer, puis
// « Lancer ». Les résultats viennent se placer EN TÊTE : l'inondation qui se
// lit, sa surface et sa plus haute lame, la part dangereuse à pied, le danger
// classe par classe avec ce qu'il veut dire, les lieux atteints et leur heure,
// et de quoi garder le résultat dans le registre des scénarios. L'étendue du
// relief ne se règle pas : le calcul la trouve. Ce que le modèle ne dit pas est
// écrit, pas sous-entendu.
// ============================================================================

const rgb = (c: readonly [number, number, number]) => `rgb(${c.join(",")})`;
const STEPS = ["warning", "danger", "extreme"] as const;
const SEVERITIES = ["extreme", "severe", "above_normal", "no_flooding", "unknown"] as const;

export function FloodPanel({ onRegister }: { /** Inscrire ce calcul libre au registre des scénarios. */ onRegister: () => void }) {
  const t = useDict();
  const m = useModules();
  const x = m.simu.flood;
  const common = m.simu.model;
  const d = m.simu.scen;
  const c = m.carte;
  const f = useFormat();
  const seed = useArgos((s) => s.floodSeed);
  const arming = useArgos((s) => s.floodArming);
  const setup = useArgos((s) => s.floodSetup);
  // Les stations sont servies sous `seismic:view` ; sans elle, le point se pose à la main.
  const stationsServed = useArgos((s) => mayRead(s.permissions, "seismic:view"));
  const gauges = useArgos((s) => s.floodGauges);
  const gaugesOn = useArgos((s) => s.floodGaugesOn);
  const gaugesBusy = useArgos((s) => s.floodBusy);
  const status = useArgos((s) => s.floodStatus);
  const sel = useArgos((s) => s.floodSel);
  const forecast = useArgos((s) => s.floodForecast);
  const polygons = useArgos((s) => s.floodPolygons);
  const mapsOn = useArgos((s) => s.floodMapsOn);
  const run = useArgos((s) => s.floodSim);
  // Relu à chaque nouvelle image : le calcul est mutable, le magasin ne signale que son compte d'images.
  const frames = useArgos((s) => s.floodFrames);
  const done = useArgos((s) => s.floodDone);
  const partial = useArgos((s) => s.floodPartial);
  const busy = useArgos((s) => s.floodSimBusy);
  const phase = useArgos((s) => s.floodPhase);
  const error = useArgos((s) => s.floodSimError);
  const progress = useArgos((s) => s.floodProgress);
  const playing = useArgos((s) => s.floodPlaying);
  const forId = useArgos((s) => s.floodFor);
  const scenario = useArgos((s) => (forId ? (s.scenariosRegister?.scenarios.find((k) => k.id === forId) ?? null) : null));
  const saved = useArgos((s) => s.floodSaved);
  const setSaved = useArgos((s) => s.markFloodSaved);
  const setArming = useArgos((s) => s.setFloodArming);
  const setSeed = useArgos((s) => s.setFloodSeed);
  const setSetup = useArgos((s) => s.setFloodSetup);
  const toggleGauges = useArgos((s) => s.toggleFloodGauges);
  const toggleMaps = useArgos((s) => s.toggleFloodMaps);
  const runSim = useArgos((s) => s.runFloodSim);
  const clearSim = useArgos((s) => s.clearFloodSim);
  const setProgress = useArgos((s) => s.setFloodProgress);
  const setPlaying = useArgos((s) => s.setFloodPlaying);
  const playScenario = useArgos((s) => s.playFloodScenario);
  const recordResult = useArgos((s) => s.recordScenarioResult);

  const one = (v: number) => f.n(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const metres = (v: number) => tpl(d.unit.m, { v: one(v) });
  const km2 = (v: number) => tpl(d.unit.km2, { v: f.n(v, v < 10 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
  const pct = (v: number) => tpl(d.unit.pct, { v: f.n(Math.round(v)) });
  const flow = (v: number) => tpl(d.unit.m3s, { v: f.n(v, { maximumFractionDigits: v < 10 ? 1 : 0 }) });
  /** Un volume d'eau, en millions de m³ : deux décimales sous dix, une au-delà. */
  const volume = (m3: number) => tpl(d.unit.hm3, { v: f.n(m3 / 1e6, m3 < 10e6 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 1 }) });
  const span = (seconds: number) => (seconds < 3600 ? tpl(d.unit.min, { v: f.n(Math.max(1, Math.round(seconds / 60))) }) : tpl(d.unit.h, { v: f.n(seconds / 3600, { maximumFractionDigits: 1 }) }));

  const locked = forId !== null;
  const water = useMemo(() => scenarioOf(setup), [setup]);
  const image = run ? run.frames[frameAt(run, progress).k] : null;
  const tSim = run ? progress * run.horizonS : 0;
  const started = run !== null && (frames > 1 || done);
  const sum = run && done ? run.summary : null;
  // Le calcul garde l'hypothèse qu'il a jouée : si l'écran en montre une autre, il le dit.
  const stale = run !== null && (hypothesisKey(run.setup) !== hypothesisKey(setup) || run.origin[0] !== seed?.[0] || run.origin[1] !== seed?.[1]);

  // La station dont part l'hypothèse, et ses débits : le pic prévu et ses seuils, quand ils se lisent en m³/s.
  const station = sel ? (gauges.find((g) => g.gaugeId === sel) ?? null) : null;
  const unit = station ? (station.thresholds?.unit ?? forecast?.unit ?? "unknown") : "unknown";
  const peak = station ? (station.peak ?? (forecast && forecast.points.length > 0 ? Math.max(...forecast.points.map((p) => p.value)) : null)) : null;
  const flows: { key: string; label: string; value: number }[] =
    station && unit === "m3/s"
      ? [
          ...(peak !== null ? [{ key: "peak", label: x.station_peak, value: peak }] : []),
          ...STEPS.flatMap((k) => {
            const v = station.thresholds?.[k];
            return typeof v === "number" ? [{ key: k, label: x.station_step[k], value: v }] : [];
          }),
        ]
      : [];
  const bounds = boundsOf("peakQ");
  const severity: Record<(typeof SEVERITIES)[number], string> = { extreme: t.flood_sev_extreme, severe: t.flood_sev_severe, above_normal: t.flood_sev_above, no_flooding: t.flood_sev_none, unknown: t.flood_sev_unknown };

  // Un calcul lancé place ses résultats en tête du panneau : on y remonte.
  const body = useRef<HTMLDivElement>(null);
  const shown = run !== null || busy;
  useEffect(() => {
    if (shown) body.current?.scrollTo({ top: 0 });
  }, [shown]);

  const label = (key: (typeof SETUP_KEYS)[FloodSource][number]): string =>
    key === "peakQ" ? x.peak : key === "durationH" ? x.duration[setup.source === "lake" ? "lake" : "river"] : key === "volumeHm3" ? x.volume[setup.source === "dam" ? "dam" : "lake"] : x.height;
  const unitOf = (key: (typeof SETUP_KEYS)[FloodSource][number]): string => (key === "peakQ" ? "m³/s" : key === "durationH" ? "h" : key === "volumeHm3" ? "Mm³" : "m");
  const value = (key: (typeof SETUP_KEYS)[FloodSource][number]): string =>
    key === "peakQ" ? flow(setup.peakQ) : key === "durationH" ? tpl(d.unit.h, { v: f.n(setup.durationH) }) : key === "volumeHm3" ? volume(setup.volumeHm3 * 1e6) : metres(setup.damHeightM);

  return (
    <>
      <PanelBody bodyRef={body}>
        {/* ------------------------------------------------ résultats */}
        {shown && (
          <PanelSection title={common.sec_results}>
            {run && started ? (
              <Lecteur
                run={run}
                progress={progress}
                playing={playing}
                onToggle={() => setPlaying(!playing)}
                onSeek={(p) => {
                  setPlaying(false);
                  setProgress(p);
                }}
              />
            ) : (
              <p role="status" className="flex items-center gap-2 text-[12.5px] text-fg-2">
                <Icon path={UI_ICONS.loading} size={14} className="shrink-0 animate-spin motion-reduce:animate-none" />
                {x.phase[phase ?? "run"]}
              </p>
            )}
            {stale && <Encart tone="warn">{common.stale}</Encart>}
            {run && started && image && (
              <dl className="grid grid-cols-2 gap-1.5">
                <Fact strong label={x.area} value={km2(image.everKm2)} />
                <Fact strong label={x.depth} value={metres(image.maxDepth)} />
                <Fact label={x.unsafe} value={km2(image.unsafeKm2)} sub={image.everKm2 > 0 ? tpl(x.unsafe_share, { p: pct((image.unsafeKm2 / image.everKm2) * 100) }) : undefined} />
                <Fact label={x.wet} value={km2(image.area)} />
                {image.volumeSea > 0 && <Fact label={x.sea} value={volume(image.volumeSea)} sub={tpl(x.share_volume, { p: pct((image.volumeSea / Math.max(1, image.volumeIn)) * 100) })} />}
              </dl>
            )}
            {run && started && <p className="text-[11.5px] leading-snug text-fg-3">{tpl(x.mesh, { m: f.n(Math.round(run.cellMeters)) })}</p>}
            {sum && sum.floodedKm2 === 0 && <Encart tone="warn">{x.dry}</Encart>}
            {sum?.truncated && <Encart tone="warn">{tpl(x.truncated, { p: pct((sum.volumeEdge / Math.max(1, sum.volumeIn)) * 100) })}</Encart>}
            {partial && !sum?.truncated && <Encart tone="warn">{x.partial}</Encart>}
          </PanelSection>
        )}

        {/* ------------------------------------------------ garder le résultat */}
        {run && started && (
          <KeepResult
            scenario={scenario}
            ready={sum !== null}
            saved={saved === run}
            hint={x.save_new_hint}
            onSave={(on) => recordResult(on.id, resultOf(run))}
            onSaved={() => setSaved(run)}
            onRegister={onRegister}
          />
        )}

        {/* ------------------------------------------------ le danger, et les lieux atteints */}
        {run && started && (
          <PanelSection title={x.legend} action={sum ? <span className="shrink-0 text-[11px] text-fg-3">{x.legend_end}</span> : undefined}>
            {/* Chaque teinte porte sa classe et ce qu'elle veut dire : la couleur seule ne dit rien à qui ne la distingue pas. */}
            <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
              {HAZARD_CLASSES.map((cls) => (
                <li key={cls} className="flex items-start gap-2 px-2.5 py-1.5">
                  <span aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: rgb(HAZARD_RGB[cls - 1]) }} />
                  <span className="min-w-0 flex-1 text-[12px] leading-snug text-fg-2">
                    <span className="font-semibold text-fg">{x.class_range[`c${cls}`]}</span>
                    {" · "}
                    {x.class_what[`c${cls}`]}
                  </span>
                  {sum && <span className="shrink-0 text-[12px] font-semibold tabular-nums text-fg">{km2(sum.byClass[cls - 1])}</span>}
                </li>
              ))}
            </ul>
            <p className="text-[11.5px] leading-snug text-fg-3">{x.legend_hint}</p>
            <Impacts run={run} tSim={tSim} />
          </PanelSection>
        )}

        {/* ------------------------------------------------ d'où part l'eau */}
        <PanelSection title={x.sec_start}>
          {forId !== null && <ScenarioLock id={forId} scenario={scenario} onLeave={() => playScenario(null)} />}
          {locked ? (
            <dl className="grid grid-cols-2 gap-1.5">
              <Fact label={x.seed} value={seed ? <bdi>{scenario?.place.label || `${f.n(seed[1], { maximumFractionDigits: 4 })} · ${f.n(seed[0], { maximumFractionDigits: 4 })}`}</bdi> : "—"} sub={scenario?.place.province ? <bdi>{scenario.place.province}</bdi> : undefined} />
              <Fact label={x.source} value={d.flood_source[setup.source]} />
              {SETUP_KEYS[setup.source].map((k) => (
                <Fact key={k} label={label(k)} value={value(k)} />
              ))}
              <Fact label={common.horizon} value={tpl(d.unit.h, { v: f.n(setup.horizonH) })} />
            </dl>
          ) : (
            <>
              <div className={lbl}>{x.seed}</div>
              <PointDepart seed={seed} arming={arming} onArm={() => setArming(!arming)} onSeed={setSeed} />
              {stationsServed && (
                <SwitchRow
                  label={x.stations}
                  hint={gaugesOn && gauges.length === 0 && !gaugesBusy ? x.stations_none : x.stations_hint}
                  on={gaugesOn}
                  onToggle={toggleGauges}
                />
              )}
              {/* Les stations portent la teinte de leur vigilance : la couleur seule ne dit rien à qui ne la distingue pas. */}
              {gaugesOn && gauges.length > 0 && (
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-fg-2">
                  {SEVERITIES.map((k) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-inset ring-fg/20" style={{ background: FLOOD_SEVERITY_COLOR[k] }} />
                      {severity[k]}
                    </li>
                  ))}
                </ul>
              )}
              {station && (
                <div className={`flex flex-col gap-2 p-2.5 ${MAP_WELL}`}>
                  <div className="flex items-start gap-2">
                    <span aria-hidden="true" className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-inset ring-fg/20" style={{ background: FLOOD_SEVERITY_COLOR[station.severity] }} />
                    <p className="min-w-0 flex-1 text-[12.5px] leading-snug">
                      <span className="block text-[11px] text-fg-3">{x.station}</span>
                      <bdi className="font-semibold text-fg">{station.siteName}</bdi>
                      {station.river && (
                        <>
                          {" · "}
                          <bdi className="text-fg-2">{station.river}</bdi>
                        </>
                      )}
                    </p>
                  </div>
                  {flows.length > 0 && (
                    <>
                      <p className="text-[11.5px] text-fg-3">{x.station_flows}</p>
                      <ul className="flex flex-col divide-y divide-line">
                        {flows.map((row) => {
                          const v = Math.min(bounds.max, Math.max(bounds.min, Math.round(row.value)));
                          return (
                            <li key={row.key} className="flex items-center gap-2 py-1">
                              <span className="min-w-0 flex-1 text-[12px] text-fg-2">{row.label}</span>
                              <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-fg">{flow(row.value)}</span>
                              <button
                                type="button"
                                className="btn-discret min-h-11 shrink-0 px-2 py-0 text-[12px] text-accent hover:text-accent lg:min-h-7"
                                aria-label={tpl(x.station_take_label, { v: flow(v) })}
                                aria-pressed={setup.source === "river" && setup.peakQ === v}
                                onClick={() => setSetup({ source: "river", peakQ: v })}
                              >
                                {x.station_take}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                  {unit === "m" && <p className="text-[12px] leading-snug text-fg-2">{x.station_level}</p>}
                  {polygons.length > 0 && <SwitchRow label={x.maps} on={mapsOn} onToggle={toggleMaps} />}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {status?.attribution ? <span className="min-w-0 text-[11px] text-fg-3">{status.attribution}</span> : <span />}
                    <ScreenLink href={HREF.prediction} className="btn-discret min-h-11 shrink-0 px-2 py-0 text-[12px] text-accent hover:text-accent lg:min-h-7">
                      {x.station_forecast}
                    </ScreenLink>
                  </div>
                </div>
              )}
            </>
          )}
        </PanelSection>

        {/* ------------------------------------------------ l'eau */}
        {!locked && (
          <PanelSection title={x.sec_water}>
            <label className="flex flex-col gap-1">
              <span className={lbl}>{x.source}</span>
              <select className={MAP_FIELD} value={setup.source} onChange={(e) => setSetup({ source: e.target.value as FloodSource })}>
                {FLOOD_SOURCES.map((k) => (
                  <option key={k} value={k}>
                    {d.flood_source[k]}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[11.5px] leading-snug text-fg-3">{d.flood_source_what[setup.source]}</p>
            {SETUP_KEYS[setup.source].map((k) => (
              <Reglage key={k} label={label(k)} value={setup[k]} unit={unitOf(k)} {...boundsOf(k)} onChange={(v) => setSetup({ [k]: v })} />
            ))}
          </PanelSection>
        )}

        {/* ------------------------------------------------ ce que ces réglages donnent */}
        <PanelSection title={x.sec_preview}>
          <dl className="grid grid-cols-2 gap-1.5">
            <Fact strong label={x.p_volume} value={volume(water.volumeM3)} />
            <Fact strong label={x.p_peak} value={flow(water.peakQ)} />
            <Fact label={x.p_duration} value={span(water.durationS)} />
            <Fact label={common.horizon} value={tpl(d.unit.h, { v: f.n(setup.horizonH) })} />
          </dl>
          {locked && <p className="text-[11.5px] leading-snug text-fg-3">{d.flood_source_what[setup.source]}</p>}
          {setup.source === "dam" && <p className="text-[11.5px] leading-snug text-fg-3">{x.p_breach}</p>}
        </PanelSection>

        {/* ------------------------------------------------ le calcul */}
        <PanelSection title={common.sec_compute}>
          {!locked && <Reglage label={common.horizon} value={setup.horizonH} unit="h" {...boundsOf("horizonH")} onChange={(v) => setSetup({ horizonH: Math.round(v) })} />}
          <Methode>{x.method}</Methode>
        </PanelSection>
      </PanelBody>

      <PanelFooter>
        {error ? (
          <div className="basis-full">
            <Encart tone={error === "seed" ? "warn" : "danger"} role="alert">
              {x.err[error]}
            </Encart>
          </div>
        ) : (
          !seed && <p className="basis-full text-[12px] text-fg-3">{x.err.seed}</p>
        )}
        <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={() => void runSim()} disabled={busy || !seed}>
          <Icon path={busy ? UI_ICONS.loading : UI_ICONS.play} size={14} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
          {busy ? t.sim_running : common.run}
        </button>
        <button type="button" className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9" onClick={clearSim} disabled={!run && !busy}>
          {c.sim_reset}
        </button>
      </PanelFooter>
    </>
  );
}
