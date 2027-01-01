"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { Curseur, Encart, Lecteur, Methode, PointDepart, Reglage, lbl } from "@/components/map/parts/simui";
import { failureText } from "@/components/scenarios/failure";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { HREF } from "@/lib/nav";
import type { Scenario } from "@/lib/scenarios";
import { headProgress } from "@/lib/sim/spread";
import { useArgos, useDict, useModules } from "@/lib/store";
import { coastName, type TsunamiLevel } from "@/lib/tsunami/coast";
import { TSUNAMI_CREST_GRADIENT, TSUNAMI_ISOCHRONE_COLOR, TSUNAMI_LEVEL_COLOR, TSUNAMI_SOURCE_COLOR, TSUNAMI_TROUGH_GRADIENT } from "@/lib/tsunami/palette";
import { resultOf, summarise } from "@/lib/tsunami/result";
import type { CoastReading, TsunamiView } from "@/lib/tsunami/run";
import { FAULTS, KNOWN_FAULTS, MAGNITUDE_RANGE, MECHANISMS, momentMagnitude, ruptureOf, sourceOf, type KnownFault, type Mechanism, type TsunamiSource } from "@/lib/tsunami/source";

// ============================================================================
// Le panneau du simulateur de tsunami (ADR 0101).
//
// Dans l'ordre du geste : la source (une faille connue du golfe de Cadix, ou
// un séisme libre), la durée à jouer, puis « Lancer ». Les résultats viennent
// se placer EN TÊTE : la vague qui se lit, la ville la plus exposée et la
// première touchée, le littoral ville par ville avec son heure, sa hauteur et
// le niveau du message, et de quoi garder le résultat dans le registre des
// scénarios. Ce que le modèle ne dit pas est écrit, pas sous-entendu.
// ============================================================================

const LEVELS: readonly TsunamiLevel[] = ["watch", "advisory", "information"];

/** Un fait de la source ou du résultat : son nom, sa valeur, ce qui la précise. */
function Fact({ label, value, sub, strong = false }: { label: string; value: ReactNode; sub?: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 px-2.5 py-2 ${MAP_WELL}`}>
      <dt className="text-[11px] leading-snug text-fg-3">{label}</dt>
      <dd className={`font-semibold leading-tight tabular-nums text-fg ${strong ? "text-[18px]" : "text-[14px]"}`}>{value}</dd>
      {sub && <dd className="truncate text-[11.5px] text-fg-2">{sub}</dd>}
    </div>
  );
}

/** Le niveau du message : sa couleur, doublée de son nom. */
function LevelMark({ level, label }: { level: TsunamiLevel; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-fg-2">
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-inset ring-fg/15" style={{ background: TSUNAMI_LEVEL_COLOR[level] }} />
      {label}
    </span>
  );
}

export function TsunamiPanel({ onRegister }: { /** Inscrire ce calcul libre au registre des scénarios. */ onRegister: () => void }) {
  const t = useDict();
  const m = useModules();
  const x = m.simu.tsu;
  const d = m.simu.scen;
  const c = m.carte;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const setup = useArgos((s) => s.tsunamiSetup);
  const epicentre = useArgos((s) => s.tsunamiEpicentre);
  const arming = useArgos((s) => s.tsunamiArming);
  const run = useArgos((s) => s.tsunamiSim);
  // Relu à chaque nouvelle image : le calcul est mutable, le magasin ne signale que son compte d'images.
  useArgos((s) => s.tsunamiFrames);
  const phase = useArgos((s) => s.tsunamiPhase);
  const busy = useArgos((s) => s.tsunamiBusy);
  const error = useArgos((s) => s.tsunamiError);
  const progress = useArgos((s) => s.tsunamiProgress);
  const playing = useArgos((s) => s.tsunamiPlaying);
  const focus = useArgos((s) => s.tsunamiFocus);
  const forId = useArgos((s) => s.tsunamiFor);
  const scenario = useArgos((s) => (forId ? (s.scenariosRegister?.scenarios.find((k) => k.id === forId) ?? null) : null));
  const canCreate = useArgos((s) => s.scenariosRegister?.canCreate === true);
  const setSetup = useArgos((s) => s.setTsunamiSetup);
  const setEpicentre = useArgos((s) => s.setTsunamiEpicentre);
  const setArming = useArgos((s) => s.setTsunamiArming);
  const runTsunami = useArgos((s) => s.runTsunami);
  const clearTsunami = useArgos((s) => s.clearTsunami);
  const setProgress = useArgos((s) => s.setTsunamiProgress);
  const setPlaying = useArgos((s) => s.setTsunamiPlaying);
  const focusTown = useArgos((s) => s.focusTsunamiTown);
  const playScenario = useArgos((s) => s.playTsunamiScenario);
  const recordResult = useArgos((s) => s.recordScenarioResult);
  const showToast = useArgos((s) => s.showToast);

  const one = (v: number) => f.n(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const metres = (v: number) => tpl(x.height_m, { v: one(v) });
  const clock = (seconds: number) => {
    const min = Math.round(seconds / 60);
    const text = min < 60 ? tpl(x.clock_min, { m: f.n(min) }) : min % 60 === 0 ? tpl(x.clock_h, { h: f.n(min / 60) }) : tpl(x.clock_hm, { h: f.n(Math.floor(min / 60)), m: String(min % 60).padStart(2, "0") });
    return tpl(x.arrival, { t: text });
  };

  const locked = forId !== null;
  const custom = setup.fault === "custom";
  const source: TsunamiSource | null = sourceOf(setup, epicentre);
  const shape = custom ? ruptureOf(setup.magnitude) : FAULTS[setup.fault as KnownFault];
  const magnitude = custom ? setup.magnitude : momentMagnitude(shape);

  // Un calcul lancé place ses résultats en tête du panneau : on y remonte.
  const body = useRef<HTMLDivElement>(null);
  const started = run !== null;
  useEffect(() => {
    if (started) body.current?.scrollTo({ top: 0 });
  }, [started]);

  // Garder le résultat : sur la fiche dont on joue l'hypothèse.
  const [saving, setSaving] = useState(false);
  const saved = useArgos((s) => s.tsunamiSaved);
  const setSaved = useArgos((s) => s.markTsunamiSaved);
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = async (on: Scenario, of: TsunamiView) => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    const r = await recordResult(on.id, resultOf(of, [on.place.ll[0], on.place.ll[1]]));
    setSaving(false);
    if (!r.ok) return setSaveError(failureText(r, d));
    setSaved(of);
    showToast(tpl(x.saved, { id: on.id }));
  };

  const tSim = run ? progress * run.horizonS : 0;
  const computedS = run ? headProgress(run) * run.horizonS : 0;
  const sum = run && run.wet ? summarise(run) : null;
  const towns = run && run.wet ? orderTowns(run) : [];
  const reached = towns.filter((k) => k.arrivalS !== null && k.arrivalS <= tSim).length;

  const sourceFacts = (
    <dl className="grid grid-cols-2 gap-1.5">
      <Fact label={x.f_magnitude} value={`Mw ${one(magnitude)}`} />
      <Fact label={x.f_rupture} value={tpl(x.rupture_value, { l: f.n(Math.round(shape.lengthKm)), w: f.n(Math.round(shape.widthKm)) })} />
      <Fact label={x.f_slip} value={metres(shape.slipM)} />
      <Fact label={x.f_top} value={tpl(d.unit.km, { v: f.n(custom ? setup.topKm : FAULTS[setup.fault as KnownFault].topKm) })} />
      <Fact label={x.f_strike} value={tpl(d.unit.deg, { v: f.n(custom ? setup.strikeDeg : FAULTS[setup.fault as KnownFault].strikeDeg) })} />
      <Fact label={x.f_dip} value={tpl(d.unit.deg, { v: f.n(custom ? setup.dipDeg : FAULTS[setup.fault as KnownFault].dipDeg) })} />
    </dl>
  );

  return (
    <>
      <PanelBody bodyRef={body}>
        {/* ------------------------------------------------ résultats */}
        {run && (
          <PanelSection title={x.sec_results}>
            {run.frames.length > 1 || run.done ? (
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
              phase &&
              phase !== "wave" &&
              phase !== "done" && (
                <p role="status" className="flex items-center gap-2 text-[12.5px] text-fg-2">
                  <Icon path={UI_ICONS.loading} size={14} className="shrink-0 animate-spin motion-reduce:animate-none" />
                  {x.phase[phase]}
                </p>
              )
            )}
            {sum && (
              <dl className="grid grid-cols-2 gap-1.5">
                <Fact strong label={d.figure.max_height} value={sum.highest ? metres(sum.highest.heightM) : x.fig_none} sub={sum.highest ? <bdi>{coastName(sum.highest, lang)}</bdi> : undefined} />
                <Fact strong label={d.figure.first_arrival} value={sum.first?.arrivalS != null ? clock(sum.first.arrivalS) : x.fig_none} sub={sum.first ? <bdi>{coastName(sum.first, lang)}</bdi> : undefined} />
                <Fact label={d.figure.towns_watch} value={f.n(sum.watch)} />
                <Fact label={d.figure.towns_advisory} value={f.n(sum.advisory)} />
                <Fact label={d.figure.seafloor_uplift} value={metres(run.uplift)} />
                <Fact label={d.figure.source_magnitude} value={`Mw ${one(momentMagnitude(run.source))}`} />
              </dl>
            )}
          </PanelSection>
        )}

        {/* ------------------------------------------------ garder le résultat */}
        {run && run.wet && (scenario ? scenario.mayWrite && scenario.status !== "archived" : canCreate) && (
          <PanelSection title={x.sec_save}>
            {saveError && (
              <Encart tone="danger" role="alert">
                {saveError}
              </Encart>
            )}
            {!run.done ? (
              <p className="text-[12px] text-fg-3">{x.save_wait}</p>
            ) : scenario ? (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" disabled={saving || saved === run} onClick={() => void save(scenario, run)}>
                  <Icon path={saved === run ? UI_ICONS.check : saving ? UI_ICONS.loading : UI_ICONS.check} size={14} className={saving ? "animate-spin motion-reduce:animate-none" : ""} />
                  {saved === run ? tpl(x.saved, { id: scenario.id }) : tpl(x.save_in, { id: scenario.id })}
                </button>
                {saved === run && (
                  <ScreenLink href={`${HREF.scenarios}?scenario=${scenario.id}`} className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9">
                    {x.sheet}
                  </ScreenLink>
                )}
              </div>
            ) : (
              <>
                <button type="button" className="btn-primaire min-h-11 text-[13px] lg:min-h-9" onClick={onRegister}>
                  <Icon path={UI_ICONS.plus} size={14} />
                  {x.save_new}
                </button>
                <p className="text-[12px] leading-snug text-fg-3">{x.save_new_hint}</p>
              </>
            )}
          </PanelSection>
        )}

        {/* ------------------------------------------------ le littoral */}
        {run && run.wet && towns.length > 0 && (
          <PanelSection title={x.sec_coast} action={<span className="text-[11px] tabular-nums text-fg-3">{tpl(x.coast_count, { n: f.n(reached), total: f.n(towns.length) })}</span>}>
            <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
              {towns.map((k) => {
                const inReach = k.arrivalS !== null && k.arrivalS <= run.horizonS;
                const hit = inReach && (k.arrivalS ?? 0) <= tSim;
                // La hauteur n'a de sens qu'une fois l'onde calculée jusque-là.
                const known = inReach && (k.arrivalS ?? 0) <= computedS;
                return (
                  <li key={k.id}>
                    <button
                      type="button"
                      aria-pressed={focus === k.id}
                      onClick={() => focusTown(focus === k.id ? null : k.id)}
                      className={`flex min-h-11 w-full items-center gap-2 px-2.5 py-1.5 text-start transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2 lg:min-h-9 ${focus === k.id ? "bg-accent-fill/10" : ""}`}
                    >
                      <span className={`min-w-0 flex-1 truncate text-[12.5px] ${hit ? "font-semibold text-fg" : "text-fg-2"}`}>
                        <bdi>{coastName(k, lang)}</bdi>
                      </span>
                      <span className={`shrink-0 text-[11.5px] tabular-nums ${hit ? "text-fg-2" : "text-fg-3"}`}>{k.arrivalS === null ? x.unreached : inReach ? clock(k.arrivalS) : x.beyond}</span>
                      {known && (
                        <>
                          <span className="w-14 shrink-0 text-end text-[12.5px] font-semibold tabular-nums text-fg">{metres(k.heightM)}</span>
                          <span className="w-[5.5rem] shrink-0">
                            <LevelMark level={k.level} label={x.level[k.level]} />
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-[11.5px] text-fg-3">{x.coast_hint}</p>
            {/* Chaque couleur porte son nom et ce qu'elle veut dire. */}
            <div className="flex flex-col gap-1">
              <h4 className="surtitre">{x.legend_levels}</h4>
              <ul className="flex flex-col gap-0.5">
                {LEVELS.map((lv) => (
                  <li key={lv} className="flex items-baseline gap-2 text-[11.5px] text-fg-2">
                    <LevelMark level={lv} label={x.level[lv]} />
                    <span className="min-w-0">{x.level_what[lv]}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1">
              <h4 className="surtitre">{x.legend_sea}</h4>
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-fg-2">
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-5 shrink-0 rounded-sm" style={{ background: TSUNAMI_CREST_GRADIENT }} />
                  {x.lg_crest}
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-5 shrink-0 rounded-sm" style={{ background: TSUNAMI_TROUGH_GRADIENT }} />
                  {x.lg_trough}
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0 w-5 shrink-0 border-t-2 border-dashed" style={{ borderColor: TSUNAMI_ISOCHRONE_COLOR }} />
                  {x.lg_iso}
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0 w-5 shrink-0 border-t-[3px]" style={{ borderColor: TSUNAMI_SOURCE_COLOR }} />
                  {x.lg_fault}
                </li>
              </ul>
            </div>
          </PanelSection>
        )}

        {/* ------------------------------------------------ la source */}
        <PanelSection title={x.sec_source}>
          {locked && (
            <div className={`flex flex-col gap-2 p-2.5 ${MAP_WELL}`}>
              <p className="text-[12.5px] font-semibold text-fg">
                {tpl(x.for_scenario, { id: forId })}
                {scenario && (
                  <>
                    {" · "}
                    <bdi className="font-medium text-fg-2">{scenario.name}</bdi>
                  </>
                )}
              </p>
              <p className="text-[12px] leading-snug text-fg-2">{x.for_body}</p>
              <div className="flex flex-wrap gap-2">
                <ScreenLink href={`${HREF.scenarios}?scenario=${forId}`} className="btn-secondaire min-h-11 flex-1 px-3 text-[12.5px] lg:min-h-8">
                  {x.sheet}
                </ScreenLink>
                <button type="button" className="btn-discret min-h-11 flex-1 px-3 text-[12.5px] lg:min-h-8" onClick={() => playScenario(null)}>
                  {x.leave}
                </button>
              </div>
            </div>
          )}
          {locked ? (
            <p className="text-[13px] font-semibold text-fg">{d.fault_name[setup.fault]}</p>
          ) : (
            <label className="flex flex-col gap-1">
              <span className={lbl}>{x.fault}</span>
              <select className={MAP_FIELD} value={setup.fault} onChange={(e) => setSetup({ fault: e.target.value === "custom" ? "custom" : (KNOWN_FAULTS.find((k) => k === e.target.value) ?? "hsf") })}>
                {KNOWN_FAULTS.map((k) => (
                  <option key={k} value={k}>
                    {d.fault_name[k]}
                  </option>
                ))}
                <option value="custom">{d.fault_name.custom}</option>
              </select>
            </label>
          )}

          {custom && !locked && (
            <>
              <div className={lbl}>{x.epicentre}</div>
              <PointDepart seed={epicentre} arming={arming} onArm={() => setArming(!arming)} onSeed={setEpicentre} />
              <Reglage label={x.f_magnitude} value={setup.magnitude} unit="Mw" min={MAGNITUDE_RANGE[0]} max={MAGNITUDE_RANGE[1]} step={0.1} onChange={(v) => setSetup({ magnitude: Math.round(v * 10) / 10 })} />
              <label className="flex flex-col gap-1">
                <span className={lbl}>{x.mechanism}</span>
                <select className={MAP_FIELD} value={setup.mechanism} onChange={(e) => setSetup({ mechanism: MECHANISMS.find((k) => k === e.target.value) ?? "reverse" })}>
                  {MECHANISMS.map((k: Mechanism) => (
                    <option key={k} value={k}>
                      {d.mechanism[k]}
                    </option>
                  ))}
                </select>
              </label>
              <Reglage label={x.strike} value={setup.strikeDeg} unit="°" min={0} max={359} step={1} onChange={(v) => setSetup({ strikeDeg: v })} />
              <Reglage label={x.dip} value={setup.dipDeg} unit="°" min={5} max={90} step={1} onChange={(v) => setSetup({ dipDeg: v })} />
              <Reglage label={x.top} value={setup.topKm} unit="km" min={0} max={50} step={0.5} onChange={(v) => setSetup({ topKm: v })} />
            </>
          )}

          {sourceFacts}
          <p className="text-[11.5px] leading-snug text-fg-3">{custom ? x.scaled_note : x.known_note}</p>
          {custom && setup.magnitude > 8 && <Encart tone="warn">{x.scaled_far}</Encart>}
          {custom && setup.mechanism === "strike" && <Encart>{x.strike_note}</Encart>}
        </PanelSection>

        {/* ------------------------------------------------ le calcul */}
        <PanelSection title={x.sec_compute}>
          {locked ? (
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between gap-2">
                <span className={lbl}>{x.horizon}</span>
                <span className="text-[13px] font-semibold tabular-nums text-fg">{tpl(d.unit.h, { v: f.n(setup.horizonH) })}</span>
              </span>
              <Curseur value={setup.horizonH} min={1} max={8} step={1} onChange={() => undefined} decorative disabled />
            </label>
          ) : (
            <Reglage label={x.horizon} value={setup.horizonH} unit="h" min={1} max={8} step={1} onChange={(v) => setSetup({ horizonH: Math.round(v) })} />
          )}
          <Methode>{x.method}</Methode>
        </PanelSection>
      </PanelBody>

      <PanelFooter>
        {error ? (
          <div className="basis-full">
            <Encart tone={error === "epicentre" ? "warn" : "danger"} role="alert">
              {x.err[error]}
            </Encart>
          </div>
        ) : (
          !source && <p className="basis-full text-[12px] text-fg-3">{x.err.epicentre}</p>
        )}
        <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={() => void runTsunami()} disabled={busy || !source}>
          <Icon path={busy ? UI_ICONS.loading : UI_ICONS.play} size={14} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
          {busy ? t.sim_running : x.run}
        </button>
        <button type="button" className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9" onClick={clearTsunami} disabled={!run && !busy}>
          {c.sim_reset}
        </button>
      </PanelFooter>
    </>
  );
}

/** Les villes dans l'ordre où l'onde les atteint ; celles qu'elle n'atteint pas dans la durée jouée viennent après, puis celles où la mer ne mène pas. */
function orderTowns(run: TsunamiView): CoastReading[] {
  const rank = (k: CoastReading) => (k.arrivalS === null ? Infinity : k.arrivalS);
  return run.coast.filter((k) => k.cells.length > 0).sort((a, b) => rank(a) - rank(b));
}
