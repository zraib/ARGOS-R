"use client";

import { useEffect, useRef } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIRE_EMBER_RGB, FIRE_NEW_RGB, FIRE_OLD_RGB } from "@/lib/fire/palette";
import { FUEL_KINDS, headRos, lengthToBreadth, type FuelKind } from "@/lib/fire/spread";
import { frameAt } from "@/lib/sim/spread";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { mayRead } from "@/lib/permissions";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { Chiffre, Encart, Impacts, Lecteur, Methode, PointDepart, Reglage, fixe, lbl, nombre } from "@/components/map/parts/simui";

// ============================================================================
// Panneau « Feux de forêt » de la carte (ADR 0011) : le simulateur de
// propagation du front, calculé ici même sur le relief — un point
// d'allumage, le combustible dominant, le vent (relevé au point par le
// courtier météo de l'API, ou réglé à la main), l'air, un horizon — et le
// feu qui gagne la carte en temps simulé, avec l'heure à laquelle il atteint
// hôpitaux, unités, abris et villes. Une simulation est une hypothèse : le
// panneau le dit en toutes lettres.
//
// L'ordre du panneau est celui du geste : où (point, combustible), dans
// quelles conditions (vent, air), sur quelle durée — puis « Lancer », et les
// résultats viennent se placer EN TÊTE, là où l'œil est déjà.
// ============================================================================

const rgb = (c: readonly [number, number, number]) => `rgb(${c.join(",")})`;

export function FirePanel() {
  const t = useDict();
  const c = useModules().carte;
  const f = useFormat();
  const seed = useArgos((s) => s.fireSeed);
  // La météo du point est servie sous `seismic:view` ; sans elle, les
  // conditions se règlent à la main.
  const meteoServie = useArgos((s) => mayRead(s.permissions, "seismic:view"));
  const arming = useArgos((s) => s.fireArming);
  const params = useArgos((s) => s.fireParams);
  const weatherAt = useArgos((s) => s.fireWeatherAt);
  const weatherBusy = useArgos((s) => s.fireWeatherBusy);
  const weatherError = useArgos((s) => s.fireWeatherError);
  const run = useArgos((s) => s.fireSim);
  // Relu à chaque nouvelle image : la course est mutable, le magasin ne signale que son compte d'images.
  useArgos((s) => s.fireFrames);
  const partial = useArgos((s) => s.firePartial);
  const simBusy = useArgos((s) => s.fireSimBusy);
  const simError = useArgos((s) => s.fireSimError);
  const progress = useArgos((s) => s.fireProgress);
  const playing = useArgos((s) => s.firePlaying);
  const setFireArming = useArgos((s) => s.setFireArming);
  const setFireSeed = useArgos((s) => s.setFireSeed);
  const setFireParams = useArgos((s) => s.setFireParams);
  const fetchFireWeather = useArgos((s) => s.fetchFireWeather);
  const runFireSim = useArgos((s) => s.runFireSim);
  const clearFireSim = useArgos((s) => s.clearFireSim);
  const setFireProgress = useArgos((s) => s.setFireProgress);
  const setFirePlaying = useArgos((s) => s.setFirePlaying);

  const fuelLabel: Record<FuelKind, string> = {
    grass: t.fire_fuel_grass,
    shrub: t.fire_fuel_shrub,
    conifer: t.fire_fuel_conifer,
    broadleaf: t.fire_fuel_broadleaf,
    sparse: t.fire_fuel_sparse,
  };
  // « d'ouest » se lit mieux que « 270° » : les huit points cardinaux, selon la langue.
  const points = t.fire_compass.split(",");
  const cardinal = points[Math.round((((params.windFromDeg % 360) + 360) % 360) / 45) % 8] ?? "";
  const tete = headRos(params);
  const lb = lengthToBreadth(params.windKmh);
  const image = run ? run.frames[frameAt(run, progress).k] : null;
  const tSim = run ? progress * run.horizonS : 0;

  // Une course lancée place ses résultats en tête du panneau : on y remonte.
  const corps = useRef<HTMLDivElement>(null);
  const enCourse = run !== null;
  useEffect(() => {
    if (enCourse) corps.current?.scrollTo({ top: 0 });
  }, [enCourse]);

  return (
    <>
      <PanelBody bodyRef={corps}>
        {/* ------------------------------------------------ résultats */}
        {run && image && (
          <PanelSection title={c.sec_results}>
            <Lecteur
              run={run}
              progress={progress}
              playing={playing}
              onToggle={() => setFirePlaying(!playing)}
              onSeek={(p) => {
                setFirePlaying(false);
                setFireProgress(p);
              }}
            />
            <dl className="grid grid-cols-2 gap-1.5">
              <Chiffre fort label={t.fire_area} value={fixe(image.area, 1)} unit="km²" />
              <Chiffre fort label={t.fire_burning} value={fixe(image.burningKm2, 1)} unit="km²" />
              <Chiffre label={t.fire_head_ros} value={nombre(run.spread.head)} unit="m/min" />
              <Chiffre label={t.sim_cells} value={f.n(Math.round(run.spread.dx))} unit="m" />
            </dl>
            {/* Chaque teinte du front porte son libellé : la couleur seule ne dit rien à qui ne la distingue pas. */}
            <ul aria-label={t.legend} className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-fg-2">
              {(
                [
                  [FIRE_NEW_RGB, c.fire_lg_new],
                  [FIRE_OLD_RGB, c.fire_lg_old],
                  [FIRE_EMBER_RGB, c.fire_lg_ember],
                ] as const
              ).map(([couleur, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: rgb(couleur) }} />
                  {label}
                </li>
              ))}
            </ul>
            {run.truncated && <Encart tone="warn">{t.fire_truncated}</Encart>}
            {partial && !run.truncated && <Encart tone="warn">{t.sim_partial}</Encart>}
            <Impacts run={run} tSim={tSim} />
          </PanelSection>
        )}

        {/* ------------------------------------------------ scénario */}
        <PanelSection title={c.sec_scenario}>
          <div className={lbl}>{t.sim_seed}</div>
          <PointDepart seed={seed} arming={arming} onArm={() => setFireArming(!arming)} onSeed={setFireSeed} />
          <label className="flex flex-col gap-1">
            <span className={lbl}>{t.fire_fuel}</span>
            <select className={MAP_FIELD} value={params.fuel} onChange={(e) => setFireParams({ fuel: e.target.value as FuelKind })}>
              {FUEL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {fuelLabel[k]}
                </option>
              ))}
            </select>
          </label>
        </PanelSection>

        {/* ------------------------------------------------ conditions au point */}
        {/* La météo du point, par le courtier de l'API — jamais un tiers depuis le poste — puis corrigeable à la main. */}
        <PanelSection
          title={c.sec_weather}
          action={
            meteoServie ? (
              <button
                type="button"
                className="btn-discret min-h-11 shrink-0 gap-1.5 px-2 py-0 text-[12px] text-accent hover:text-accent lg:min-h-7"
                onClick={() => void fetchFireWeather()}
                disabled={!seed || weatherBusy}
              >
                <Icon path={UI_ICONS.refresh} size={12} className={weatherBusy ? "animate-spin motion-reduce:animate-none" : ""} />
                {t.fire_weather_btn}
              </button>
            ) : undefined
          }
        >
          {weatherAt && <p className="text-[11.5px] text-fg-3">{tpl(t.fire_weather_at, { at: f.time(weatherAt) })}</p>}
          {!weatherAt && weatherError && <Encart tone="warn">{t.fire_weather_fail}</Encart>}
          <Reglage label={t.fire_wind} value={params.windKmh} unit="km/h" min={0} max={120} step={1} onChange={(v) => setFireParams({ windKmh: v })} />
          <Reglage label={`${t.fire_wind_from} · ${cardinal}`} value={params.windFromDeg} unit="°" min={0} max={359} step={1} onChange={(v) => setFireParams({ windFromDeg: v })} />
          <Reglage label={t.fire_humidity} value={params.humidityPct} unit="%" min={5} max={100} step={1} onChange={(v) => setFireParams({ humidityPct: v })} />
          <Reglage label={t.fire_temp} value={params.tempC} unit="°C" min={0} max={50} step={1} onChange={(v) => setFireParams({ tempC: v })} />
          {/* Ce que les réglages donnent AVANT de lancer : la vitesse de tête et la forme de l'ellipse. */}
          <dl className={`grid grid-cols-2 divide-x divide-line rtl:divide-x-reverse ${MAP_WELL}`}>
            <div className="px-2.5 py-1.5">
              <dt className="text-[11px] text-fg-3">{t.fire_head_ros}</dt>
              <dd className="text-[13px] font-semibold tabular-nums text-fg">≈ {nombre(tete)} m/min</dd>
            </div>
            <div className="px-2.5 py-1.5">
              <dt className="text-[11px] text-fg-3">{t.fire_lb}</dt>
              <dd className="text-[13px] font-semibold tabular-nums text-fg">{fixe(lb, 1)}</dd>
            </div>
          </dl>
        </PanelSection>

        {/* ------------------------------------------------ calcul */}
        <PanelSection title={c.sec_compute}>
          <Reglage label={t.sim_horizon} value={params.horizonH} unit="h" min={1} max={24} step={1} onChange={(v) => setFireParams({ horizonH: v })} />
          <label className="flex flex-col gap-1">
            <span className={lbl}>{t.sim_extent}</span>
            <select className={MAP_FIELD} value={params.extentKm} onChange={(e) => setFireParams({ extentKm: Number(e.target.value) === 50 ? 50 : 25 })}>
              <option value={25}>{t.sim_extent_25}</option>
              <option value={50}>{t.sim_extent_50}</option>
            </select>
          </label>
          <Methode>{t.fire_sim_hint}</Methode>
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
        <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={() => void runFireSim()} disabled={simBusy || !seed}>
          <Icon path={simBusy ? UI_ICONS.loading : UI_ICONS.play} size={14} className={simBusy ? "animate-spin motion-reduce:animate-none" : ""} />
          {simBusy ? t.sim_running : t.sim_run}
        </button>
        <button type="button" className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9" onClick={clearFireSim} disabled={!run && !simBusy}>
          {c.sim_reset}
        </button>
      </PanelFooter>
    </>
  );
}
