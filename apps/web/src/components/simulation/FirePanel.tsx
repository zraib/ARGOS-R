"use client";

import { useEffect, useMemo, useRef } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { Encart, Impacts, Lecteur, Methode, PointDepart, Reglage, lbl } from "@/components/map/parts/simui";
import { Fact, KeepResult, ScenarioLock } from "@/components/simulation/parts";
import { Icon } from "@/components/ui/Icon";
import { FUELS_BY_FAMILY, FUEL_MODELS, fuelOf } from "@/lib/fire/fuels";
import { FLAME_CLASS_RGB } from "@/lib/fire/palette";
import { boundsOf, resultOf, summarise } from "@/lib/fire/result";
import type { FlameClass } from "@/lib/fire/rothermel";
import { behaviourOf } from "@/lib/fire/spread";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { mayRead } from "@/lib/permissions";
import { frameAt } from "@/lib/sim/spread";
import { useArgos, useDict, useModules } from "@/lib/store";

// ============================================================================
// Le panneau du simulateur de feu de forêt (ADR 0102).
//
// Dans l'ordre du geste : où le feu part et dans quoi, le temps qu'il fait, ce
// que ces réglages donnent avant tout calcul, la durée à jouer, puis
// « Lancer ». Les résultats viennent se placer EN TÊTE : le front qui se lit,
// la surface et le tour du feu, la part où la lutte en tête ne tient plus, la
// flamme classe par classe avec ce que les secours peuvent y faire, les lieux
// atteints et leur heure, et de quoi garder le résultat dans le registre des
// scénarios. Ce que le modèle ne dit pas est écrit, pas sous-entendu.
// ============================================================================

const CLASSES: readonly FlameClass[] = [1, 2, 3, 4];
const rgb = (c: readonly [number, number, number]) => `rgb(${c.join(",")})`;

export function FirePanel({ onRegister }: { /** Inscrire ce calcul libre au registre des scénarios. */ onRegister: () => void }) {
  const t = useDict();
  const m = useModules();
  const x = m.simu.fire;
  const common = m.simu.model;
  const d = m.simu.scen;
  const c = m.carte;
  const f = useFormat();
  const seed = useArgos((s) => s.fireSeed);
  const arming = useArgos((s) => s.fireArming);
  const setup = useArgos((s) => s.fireSetup);
  // La météo du point est servie sous `seismic:view` ; sans elle, les conditions se règlent à la main.
  const weatherServed = useArgos((s) => mayRead(s.permissions, "seismic:view"));
  const weatherAt = useArgos((s) => s.fireWeatherAt);
  const weatherBusy = useArgos((s) => s.fireWeatherBusy);
  const weatherError = useArgos((s) => s.fireWeatherError);
  const run = useArgos((s) => s.fireSim);
  // Relu à chaque nouvelle image : le calcul est mutable, le magasin ne signale que son compte d'images.
  const frames = useArgos((s) => s.fireFrames);
  const done = useArgos((s) => s.fireDone);
  const partial = useArgos((s) => s.firePartial);
  const busy = useArgos((s) => s.fireSimBusy);
  const error = useArgos((s) => s.fireSimError);
  const progress = useArgos((s) => s.fireProgress);
  const playing = useArgos((s) => s.firePlaying);
  const forId = useArgos((s) => s.fireFor);
  const scenario = useArgos((s) => (forId ? (s.scenariosRegister?.scenarios.find((k) => k.id === forId) ?? null) : null));
  const saved = useArgos((s) => s.fireSaved);
  const setSaved = useArgos((s) => s.markFireSaved);
  const setArming = useArgos((s) => s.setFireArming);
  const setSeed = useArgos((s) => s.setFireSeed);
  const setSetup = useArgos((s) => s.setFireSetup);
  const fetchWeather = useArgos((s) => s.fetchFireWeather);
  const runSim = useArgos((s) => s.runFireSim);
  const clearSim = useArgos((s) => s.clearFireSim);
  const setProgress = useArgos((s) => s.setFireProgress);
  const setPlaying = useArgos((s) => s.setFirePlaying);
  const playScenario = useArgos((s) => s.playFireScenario);
  const recordResult = useArgos((s) => s.recordScenarioResult);

  const one = (v: number) => f.n(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const metres = (v: number) => tpl(d.unit.m, { v: one(v) });
  const km2 = (v: number) => tpl(d.unit.km2, { v: f.n(v, v < 10 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
  const km = (v: number) => tpl(d.unit.km, { v: one(v) });
  const pct = (v: number) => tpl(d.unit.pct, { v: f.n(Math.round(v)) });
  /** Une vitesse de feu se lit sur trois ordres de grandeur : deux décimales sous le mètre par minute, aucune au-delà de dix. */
  const speed = (v: number) => tpl(x.speed, { v: f.n(v, v < 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : v < 10 ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }) });
  // « d'ouest » se lit mieux que « 270° » : les huit points cardinaux, selon la langue.
  const points = x.compass.split(",");
  const cardinal = (deg: number) => points[Math.round((((deg % 360) + 360) % 360) / 45) % 8] ?? "";

  const locked = forId !== null;
  const behaviour = useMemo(() => behaviourOf(setup), [setup]);
  const image = run ? run.frames[frameAt(run, progress).k] : null;
  const tSim = run ? progress * run.horizonS : 0;
  const started = run !== null && (frames > 1 || done);
  // Le bilan de fin de course : une fois, quand le calcul est fini.
  const sum = useMemo(() => (run && done ? summarise(run) : null), [run, done]);
  // Le calcul garde l'hypothèse qu'il a jouée : si l'écran en montre une autre, il le dit.
  const stale = run !== null && (JSON.stringify(run.setup) !== JSON.stringify(setup) || run.origin[0] !== seed?.[0] || run.origin[1] !== seed?.[1]);

  // Un calcul lancé place ses résultats en tête du panneau : on y remonte.
  const body = useRef<HTMLDivElement>(null);
  const shown = run !== null;
  useEffect(() => {
    if (shown) body.current?.scrollTo({ top: 0 });
  }, [shown]);

  const preview = (
    <>
      {behaviour.burns ? (
        <dl className="grid grid-cols-2 gap-1.5">
          <Fact strong label={x.head} value={speed(behaviour.head)} />
          <Fact strong label={x.flame} value={metres(behaviour.flameM)} />
          <Fact label={x.flank} value={speed(behaviour.flank)} />
          <Fact label={x.back} value={speed(behaviour.back)} />
        </dl>
      ) : (
        <Encart tone="warn">{tpl(x.wet, { mx: pct(FUEL_MODELS[setup.fuel].mxDead * 100) })}</Encart>
      )}
      <dl className={`flex items-baseline justify-between gap-2 px-2.5 py-1.5 ${MAP_WELL}`}>
        <dt className="text-[12px] text-fg-2">{x.dead}</dt>
        <dd className="text-[13px] font-semibold tabular-nums text-fg">{pct(behaviour.deadPct)}</dd>
      </dl>
      {behaviour.burns && (
        <p className="flex items-start gap-2 text-[12px] leading-snug text-fg-2">
          <span aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: rgb(FLAME_CLASS_RGB[behaviour.flameClass - 1]) }} />
          <span className="min-w-0">
            <span className="font-semibold text-fg">{x.class_range[`c${behaviour.flameClass}`]}</span>
            {" · "}
            {x.class_what[`c${behaviour.flameClass}`]}
          </span>
        </p>
      )}
      <p className="text-[11.5px] leading-snug text-fg-3">{x.preview_hint}</p>
    </>
  );

  return (
    <>
      <PanelBody bodyRef={body}>
        {/* ------------------------------------------------ résultats */}
        {run && (
          <PanelSection title={common.sec_results}>
            {started ? (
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
                {x.phase}
              </p>
            )}
            {stale && <Encart tone="warn">{common.stale}</Encart>}
            {started && image && (
              <dl className="grid grid-cols-2 gap-1.5">
                <Fact strong label={x.area} value={km2(image.area)} />
                <Fact strong label={x.perimeter} value={km(image.perimeterKm)} />
                <Fact label={x.beyond} value={km2(image.beyondKm2)} sub={image.area > 0 ? tpl(x.beyond_share, { p: pct((image.beyondKm2 / image.area) * 100) }) : undefined} />
                <Fact label={x.reach} value={sum ? km(sum.reachKm) : "…"} sub={x.reach_sub} />
              </dl>
            )}
            {run.truncated && <Encart tone="warn">{x.truncated}</Encart>}
            {partial && !run.truncated && <Encart tone="warn">{x.partial}</Encart>}
          </PanelSection>
        )}

        {/* ------------------------------------------------ garder le résultat */}
        {run && started && (
          <KeepResult scenario={scenario} ready={done} saved={saved === run} hint={x.save_new_hint} onSave={(on) => recordResult(on.id, resultOf(run))} onSaved={() => setSaved(run)} onRegister={onRegister} />
        )}

        {/* ------------------------------------------------ la flamme, et les lieux atteints */}
        {run && started && (
          <PanelSection title={x.legend} action={sum ? <span className="shrink-0 text-[11px] text-fg-3">{x.reach_sub}</span> : undefined}>
            {/* Chaque teinte porte sa hauteur de flamme et ce qu'elle veut dire : la couleur seule ne dit rien à qui ne la distingue pas. */}
            <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
              {CLASSES.map((cls) => (
                <li key={cls} className="flex items-start gap-2 px-2.5 py-1.5">
                  <span aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: rgb(FLAME_CLASS_RGB[cls - 1]) }} />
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

        {/* ------------------------------------------------ l'allumage */}
        <PanelSection title={x.sec_start}>
          {forId !== null && <ScenarioLock id={forId} scenario={scenario} onLeave={() => playScenario(null)} />}
          {locked ? (
            <dl className="grid grid-cols-2 gap-1.5">
              <Fact label={x.seed} value={seed ? <bdi>{scenario?.place.label || `${f.n(seed[1], { maximumFractionDigits: 4 })} · ${f.n(seed[0], { maximumFractionDigits: 4 })}`}</bdi> : "—"} sub={scenario?.place.province ? <bdi>{scenario.place.province}</bdi> : undefined} />
              <Fact label={x.fuel} value={d.fuel_kind[setup.fuel]} />
              <Fact label={x.wind} value={tpl(d.unit.kmh, { v: f.n(setup.windKmh) })} sub={`${x.wind_from} ${cardinal(setup.windFromDeg)} (${tpl(d.unit.deg, { v: f.n(setup.windFromDeg) })})`} />
              <Fact label={x.sec_weather} value={`${tpl(d.unit.c, { v: f.n(setup.tempC) })} · ${pct(setup.humidityPct)}`} sub={`${x.temp} · ${x.humidity}`} />
              <Fact label={x.live} value={pct(setup.livePct)} />
              <Fact label={common.horizon} value={tpl(d.unit.h, { v: f.n(setup.horizonH) })} />
            </dl>
          ) : (
            <>
              <div className={lbl}>{x.seed}</div>
              <PointDepart seed={seed} arming={arming} onArm={() => setArming(!arming)} onSeed={setSeed} />
              <label className="flex flex-col gap-1">
                <span className={lbl}>{x.fuel}</span>
                <select className={MAP_FIELD} value={setup.fuel} onChange={(e) => setSetup({ fuel: fuelOf(e.target.value) ?? setup.fuel })}>
                  {FUELS_BY_FAMILY.map((g) => (
                    <optgroup key={g.family} label={x.fuel_family[g.family]}>
                      {g.kinds.map((k) => (
                        <option key={k} value={k}>
                          {d.fuel_kind[k]}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </>
          )}
          <p className="text-[11.5px] leading-snug text-fg-3">{x.fuel_what[setup.fuel]}</p>
        </PanelSection>

        {/* ------------------------------------------------ le temps qu'il fait */}
        {/* La météo du point vient du courtier de l'API, jamais d'un tiers depuis le poste, puis se corrige à la main. */}
        {!locked && (
          <PanelSection
            title={x.sec_weather}
            action={
              weatherServed ? (
                <button type="button" className="btn-discret min-h-11 shrink-0 gap-1.5 px-2 py-0 text-[12px] text-accent hover:text-accent lg:min-h-7" onClick={() => void fetchWeather()} disabled={!seed || weatherBusy}>
                  <Icon path={UI_ICONS.refresh} size={12} className={weatherBusy ? "animate-spin motion-reduce:animate-none" : ""} />
                  {x.weather_btn}
                </button>
              ) : undefined
            }
          >
            {weatherAt && <p className="text-[11.5px] text-fg-3">{tpl(x.weather_at, { at: f.time(weatherAt) })}</p>}
            {!weatherAt && weatherError && <Encart tone="warn">{x.weather_fail}</Encart>}
            <Reglage label={x.wind} value={setup.windKmh} unit="km/h" {...boundsOf("windKmh")} onChange={(v) => setSetup({ windKmh: v })} />
            <Reglage label={`${x.wind_from} · ${cardinal(setup.windFromDeg)}`} value={setup.windFromDeg} unit="°" {...boundsOf("windFromDeg")} step={1} onChange={(v) => setSetup({ windFromDeg: v })} />
            <Reglage label={x.temp} value={setup.tempC} unit="°C" {...boundsOf("tempC")} onChange={(v) => setSetup({ tempC: v })} />
            <Reglage label={x.humidity} value={setup.humidityPct} unit="%" {...boundsOf("humidityPct")} onChange={(v) => setSetup({ humidityPct: v })} />
            <Reglage label={x.live} value={setup.livePct} unit="%" {...boundsOf("livePct")} onChange={(v) => setSetup({ livePct: v })} />
            <p className="text-[11.5px] leading-snug text-fg-3">{x.live_hint}</p>
          </PanelSection>
        )}

        {/* ------------------------------------------------ ce que ces réglages donnent */}
        <PanelSection title={x.sec_preview}>{preview}</PanelSection>

        {/* ------------------------------------------------ le calcul */}
        <PanelSection title={common.sec_compute}>
          {!locked && <Reglage label={common.horizon} value={setup.horizonH} unit="h" {...boundsOf("horizonH")} onChange={(v) => setSetup({ horizonH: Math.round(v) })} />}
          <Methode>{x.method}</Methode>
        </PanelSection>
      </PanelBody>

      <PanelFooter>
        {error ? (
          <div className="basis-full">
            <Encart tone={error === "seed" || error === "wet" ? "warn" : "danger"} role="alert">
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
