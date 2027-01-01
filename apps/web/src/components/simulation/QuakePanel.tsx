"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { Encart, Methode, PointDepart, Reglage, lbl } from "@/components/map/parts/simui";
import { Fact, KeepResult, ScenarioLock } from "@/components/simulation/parts";
import { Icon } from "@/components/ui/Icon";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_WELL } from "@/lib/map/overlay";
import { exposedFrom, exposureOf, type ShakenCommune } from "@/lib/quake/exposure";
import { FITTED_KM, QUAKE_BOUNDS, degreeOf, roman, strongIntensity } from "@/lib/quake/intensity";
import { ANCHOR_DEGREE, KNOWN_QUAKES, anchorsOf, knownOf } from "@/lib/quake/known";
import { degreeColor } from "@/lib/quake/palette";
import { DAMAGE_DEGREE, aftershockOf, bandOf, resultOf, shaken, type QuakePlace } from "@/lib/quake/result";
import { quakeSites } from "@/lib/quake/sites";
import { useArgos, useDict, useModules } from "@/lib/store";

// ============================================================================
// Le panneau du simulateur de séisme (ADR 0104).
//
// Un séisme se pose en trois gestes : l'épicentre, la magnitude, la profondeur.
// L'équation répond d'un trait, sans bouton à presser : chaque réglage redonne
// les zones sur la carte. Les résultats se placent EN TÊTE : l'intensité à
// l'épicentre, jusqu'où vont les dégâts, les habitants de la zone des dégâts,
// la plus forte réplique attendue ; puis les zones degré par degré avec ce que
// chaque degré veut dire, la population exposée commune par commune (ADR 0106),
// les provinces au chef-lieu, et ce que la zone des dégâts contient des
// capacités de la station. Ce que l'équation ne dit pas est écrit, pas
// sous-entendu : ni dégâts chiffrés, ni victimes. Un séisme connu, rejoué,
// rappelle son bilan réel : c'est le repère de qui pose le bilan d'un scénario.
// ============================================================================

/** Ce qu'on montre d'une liste avant « tout afficher ». */
const SHORT = 6;
// Dans les bornes du registre (magnitude 7,9 au plus, foyer à 5 km au moins), l'équation ne dépasse pas le degré VIII.
const DEGREES = [4, 5, 6, 7, 8] as const;
type DegreeKey = `d${(typeof DEGREES)[number]}`;
const keyOf = (degree: number): DegreeKey => `d${Math.min(8, Math.max(4, degree)) as (typeof DEGREES)[number]}`;

export function QuakePanel({ onRegister }: { /** Inscrire ce calcul libre au registre des scénarios. */ onRegister: () => void }) {
  const t = useDict();
  const m = useModules();
  const x = m.simu.quake;
  const common = m.simu.model;
  const d = m.simu.scen;
  const c = m.carte;
  const f = useFormat();
  const epicentre = useArgos((s) => s.shakeEpicentre);
  const picking = useArgos((s) => s.simPicking === "shake");
  const setup = useArgos((s) => s.shakeSetup);
  const run = useArgos((s) => s.shakeRun);
  const forId = useArgos((s) => s.shakeFor);
  const scenario = useArgos((s) => (forId ? (s.scenariosRegister?.scenarios.find((k) => k.id === forId) ?? null) : null));
  const saved = useArgos((s) => s.shakeSaved);
  const setSaved = useArgos((s) => s.markShakeSaved);
  const setPicking = useArgos((s) => s.setSimPicking);
  const setEpicentre = useArgos((s) => s.setShakeEpicentre);
  const setSetup = useArgos((s) => s.setShakeSetup);
  const playShake = useArgos((s) => s.playShake);
  const clear = useArgos((s) => s.clearShake);
  const playScenario = useArgos((s) => s.playShakeScenario);
  const recordResult = useArgos((s) => s.recordScenarioResult);
  // Les lieux de la station : lus au magasin, mesurés ici.
  const provinces = useArgos((s) => s.provinces);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const shelters = useArgos((s) => s.shelters);
  const cities = useArgos((s) => s.cities);
  const [allProvinces, setAllProvinces] = useState(false);
  const [allTowns, setAllTowns] = useState(false);

  const one = (v: number) => f.n(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const km = (v: number) => tpl(d.unit.km, { v: f.n(Math.round(v)) });
  /** « VII · 7,4 » : le degré, puis la valeur de l'équation. */
  const degree = (v: number) => `${roman(degreeOf(v))}\u00a0·\u00a0${one(v)}`;
  /** Une somme d'habitants est une estimation : trois chiffres significatifs, pas un recensement. */
  const crowd = (v: number) => (v >= 10_000 ? f.n(v, { notation: "compact", maximumSignificantDigits: 3 }) : f.n(Math.round(v / 100) * 100));

  const locked = forId !== null;
  const sites = useMemo(() => quakeSites({ provinces, hospitals, units, incidents, engagements, shelters, cities }), [provinces, hospitals, units, incidents, engagements, shelters, cities]);
  const places = useMemo(() => (run ? shaken(run, sites) : []), [run, sites]);
  const seats = places.filter((p) => p.kind === "province");
  const inDamage = (kind: QuakePlace["kind"]) => places.filter((p) => p.kind === kind && p.degree >= DAMAGE_DEGREE);
  const hit = { hospital: inDamage("hospital"), unit: inDamage("unit"), shelter: inDamage("shelter") };
  // La population : chaque commune au degré que l'équation donne à son centre.
  // Tant que les communes ne sont pas lues, on ne dit rien de la population : zéro habitant serait une affirmation.
  const exposure = useMemo(() => (run && cities.length > 0 ? exposureOf(run, cities) : null), [run, cities]);
  const anchors = useMemo(() => anchorsOf(cities), [cities]);
  const inZone = exposure ? exposedFrom(exposure, DAMAGE_DEGREE) : null;
  const towns = exposure?.communes.filter((t) => t.degree >= DAMAGE_DEGREE) ?? [];
  const after = run ? aftershockOf(run) : null;
  const known = run ? knownOf(run) : null;

  /** Jusqu'où va un degré : une distance, « plus de 300 km », ou nulle part. */
  const reach = (deg: number) => {
    const band = run ? bandOf(run, deg) : null;
    return !band ? x.nowhere : band.beyond ? tpl(x.beyond, { km: km(FITTED_KM) }) : km(band.radiusKm);
  };

  // Un séisme posé place ses résultats en tête du panneau : on y remonte.
  const body = useRef<HTMLDivElement>(null);
  const shown = run !== null;
  useEffect(() => {
    if (shown) body.current?.scrollTo({ top: 0 });
  }, [shown]);

  const town = (p: ShakenCommune) => (
    <li key={p.id} className="flex items-center gap-2 px-2.5 py-1.5">
      <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: degreeColor(p.degree) }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium text-fg">
          <bdi>{p.name}</bdi>
        </span>
        <span className="block truncate text-[11.5px] text-fg-3">
          <bdi>{p.province}</bdi>
          {" · "}
          {tpl(x.away, { km: km(p.km) })}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-[12.5px] font-semibold tabular-nums text-fg">{tpl(x.inhab, { n: f.n(p.pop) })}</span>
        <span className="text-[11.5px] tabular-nums text-fg-3">{degree(p.intensity)}</span>
      </span>
    </li>
  );

  const place = (p: QuakePlace) => (
    <li key={p.id} className="flex items-center gap-2 px-2.5 py-1.5">
      <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: degreeColor(p.degree) }} />
      <span className="min-w-0 flex-1">
        {/* Le nom s'isole, mais s'aligne du côté de la langue de l'écran. */}
        <span className="block truncate text-[12.5px] font-medium text-fg">
          <bdi>{p.name}</bdi>
        </span>
        <span className="block truncate text-[11.5px] text-fg-3">
          {p.region ? (
            <>
              <bdi>{p.region}</bdi>
              {" · "}
            </>
          ) : null}
          {tpl(x.away, { km: km(p.km) })}
        </span>
      </span>
      <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-fg">{degree(p.intensity)}</span>
    </li>
  );

  return (
    <>
      <PanelBody bodyRef={body}>
        {/* ------------------------------------------------ résultats */}
        {run && (
          <PanelSection title={common.sec_results}>
            <dl className="grid grid-cols-2 gap-1.5">
              <Fact strong label={x.peak} value={degree(run.peak)} sub={tpl(x.peak_sub, { s: one(run.spread) })} />
              <Fact strong label={x.damage_reach} value={reach(DAMAGE_DEGREE)} sub={tpl(x.from_degree, { d: roman(DAMAGE_DEGREE) })} />
              {inZone && <Fact label={x.people} value={crowd(inZone.people)} sub={inZone.strong > inZone.people ? tpl(x.people_sub, { n: crowd(inZone.strong) }) : undefined} />}
              {after && (
                <Fact
                  label={x.aftershock}
                  value={tpl(x.mag, { m: one(after.magnitude) })}
                  sub={after.peak === null ? x.aftershock_small : after.damageKm > 0 ? tpl(x.aftershock_damage, { d: roman(DAMAGE_DEGREE), km: km(after.damageKm) }) : x.aftershock_light}
                />
              )}
            </dl>
            {known && (
              <Encart>
                {tpl(x.known_toll, { dead: f.n(known.dead), injured: f.n(known.injured) })}
                {known.displaced !== null && ` ${tpl(x.known_displaced, { n: f.n(known.displaced) })}`}{" "}
                {tpl(x.known_observed, {
                  d: roman(known.observedDegree),
                  m: degree(run.peak),
                  s: degree(Math.min(10, strongIntensity(run.setup.magnitude, run.setup.depthKm, 0))),
                })}
              </Encart>
            )}
            <Encart>{x.caution}</Encart>
          </PanelSection>
        )}

        {/* ------------------------------------------------ garder le résultat */}
        {run && <KeepResult scenario={scenario} ready saved={saved === run} hint={x.save_new_hint} onSave={(on) => recordResult(on.id, resultOf(run, sites, exposure))} onSaved={() => setSaved(run)} onRegister={onRegister} />}

        {/* ------------------------------------------------ les zones, degré par degré */}
        {run && (
          <PanelSection title={x.sec_zones}>
            {/* Chaque teinte porte son degré et ce qu'il veut dire : la couleur seule ne dit rien à qui ne la distingue pas. */}
            <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
              {run.bands.map((b) => (
                <li key={b.degree} className="flex items-start gap-2 px-2.5 py-1.5">
                  <span aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: degreeColor(b.degree) }} />
                  <span className="min-w-0 flex-1 text-[12px] leading-snug text-fg-2">
                    <span className="font-semibold text-fg">{roman(b.degree)}</span>
                    {" · "}
                    {x.degree_what[keyOf(b.degree)]}
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold tabular-nums text-fg">{b.beyond ? tpl(x.beyond, { km: km(FITTED_KM) }) : km(b.radiusKm)}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11.5px] leading-snug text-fg-3">{x.zones_hint}</p>
          </PanelSection>
        )}

        {/* ------------------------------------------------ la population exposée */}
        {run && exposure && (
          <PanelSection title={x.sec_people}>
            {exposure.rows.length === 0 ? (
              <p className="text-[12px] text-fg-3">{x.people_none}</p>
            ) : (
              <table className={`w-full border-separate border-spacing-0 text-[12px] ${MAP_WELL}`}>
                <thead>
                  <tr className="text-[11px] text-fg-3">
                    <th scope="col" className="px-2.5 py-1.5 text-start font-medium">
                      {x.col_degree}
                    </th>
                    <th scope="col" className="px-2 py-1.5 text-end font-medium">
                      {x.col_median}
                    </th>
                    <th scope="col" className="px-2.5 py-1.5 text-end font-medium">
                      {x.col_strong}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...exposure.rows].reverse().map((r) => (
                    <tr key={r.degree}>
                      <th scope="row" className="border-t border-line px-2.5 py-1.5 text-start font-medium text-fg">
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: degreeColor(r.degree) }} />
                          {tpl(x.row_degree, { d: roman(r.degree) })}
                        </span>
                      </th>
                      <td className="border-t border-line px-2 py-1.5 text-end font-semibold tabular-nums text-fg">{r.people > 0 ? crowd(r.people) : "—"}</td>
                      <td className="border-t border-line px-2.5 py-1.5 text-end tabular-nums text-fg-2">{crowd(r.strong)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="text-[11.5px] leading-snug text-fg-3">{x.people_hint}</p>

            {/* Les séismes connus, comptés de la même façon : de quoi poser un bilan. */}
            <div className={`flex flex-col gap-1.5 px-2.5 py-2 ${MAP_WELL}`}>
              <p className="text-[11px] text-fg-3">{tpl(x.anchors, { d: roman(ANCHOR_DEGREE) })}</p>
              <ul className="flex flex-col gap-1.5">
                {anchors.map((a) => (
                  <li key={a.quake.key} className="flex items-baseline gap-2 text-[12px]">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-fg">{x.known[a.quake.key]}</span>
                      <span className="block truncate text-[11.5px] text-fg-3">{tpl(x.anchor_toll, { dead: f.n(a.quake.dead), injured: f.n(a.quake.injured) })}</span>
                    </span>
                    <span className="shrink-0 text-end tabular-nums">
                      <span className="block font-semibold text-fg">{crowd(a.people)}</span>
                      <span className="block text-[11.5px] text-fg-3">{tpl(x.up_to, { n: crowd(a.strong) })}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {towns.length > 0 && (
              <>
                <div className={`${lbl} flex items-baseline justify-between gap-2`}>
                  <span>{x.towns}</span>
                  <span className="shrink-0 text-[11px] font-normal text-fg-3">{tpl(x.towns_count, { n: f.n(towns.length), d: roman(DAMAGE_DEGREE) })}</span>
                </div>
                <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>{(allTowns ? towns : towns.slice(0, SHORT)).map(town)}</ul>
                {towns.length > SHORT && (
                  <button type="button" className="btn-discret min-h-11 self-start px-0 text-[12px] text-accent hover:text-accent lg:min-h-7" aria-expanded={allTowns} onClick={() => setAllTowns((v) => !v)}>
                    {allTowns ? x.less : tpl(x.more, { n: f.n(towns.length) })}
                  </button>
                )}
              </>
            )}
          </PanelSection>
        )}

        {/* ------------------------------------------------ les provinces */}
        {run && (
          <PanelSection title={x.sec_provinces} action={<span className="shrink-0 text-[11px] text-fg-3">{tpl(x.provinces_count, { n: f.n(seats.length), d: f.n(seats.filter((p) => p.degree >= DAMAGE_DEGREE).length) })}</span>}>
            {seats.length === 0 ? (
              <p className="text-[12px] text-fg-3">{x.provinces_none}</p>
            ) : (
              <>
                <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>{(allProvinces ? seats : seats.slice(0, SHORT)).map(place)}</ul>
                {seats.length > SHORT && (
                  <button type="button" className="btn-discret min-h-11 self-start px-0 text-[12px] text-accent hover:text-accent lg:min-h-7" aria-expanded={allProvinces} onClick={() => setAllProvinces((v) => !v)}>
                    {allProvinces ? x.less : tpl(x.more, { n: f.n(seats.length) })}
                  </button>
                )}
              </>
            )}
            <p className="text-[11.5px] leading-snug text-fg-3">{x.provinces_hint}</p>
          </PanelSection>
        )}

        {/* ------------------------------------------------ ce que la zone des dégâts contient */}
        {run && (
          <PanelSection title={tpl(x.sec_means, { d: roman(DAMAGE_DEGREE) })}>
            <dl className="grid grid-cols-3 gap-1.5">
              <Fact label={d.reach_kind.hospital} value={f.n(hit.hospital.length)} />
              <Fact label={d.reach_kind.unit} value={f.n(hit.unit.length)} />
              <Fact label={d.reach_kind.shelter} value={f.n(hit.shelter.length)} />
            </dl>
            {hit.hospital.length > 0 && <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>{hit.hospital.slice(0, SHORT).map(place)}</ul>}
            <p className="text-[11.5px] leading-snug text-fg-3">{x.means_hint}</p>
          </PanelSection>
        )}

        {/* ------------------------------------------------ le séisme */}
        <PanelSection title={x.sec_source}>
          {forId !== null && <ScenarioLock id={forId} scenario={scenario} onLeave={() => playScenario(null)} />}
          {locked ? (
            <dl className="grid grid-cols-2 gap-1.5">
              <Fact
                label={x.epicentre}
                value={epicentre ? <bdi>{scenario?.place.label || `${f.n(epicentre[1], { maximumFractionDigits: 4 })} · ${f.n(epicentre[0], { maximumFractionDigits: 4 })}`}</bdi> : "—"}
                sub={scenario?.place.province ? <bdi>{scenario.place.province}</bdi> : undefined}
              />
              <Fact label={d.param.magnitude} value={one(setup.magnitude)} />
              <Fact label={x.depth} value={km(setup.depthKm)} />
              <Fact label={d.param.night} value={setup.night ? x.night : x.day} />
            </dl>
          ) : (
            <>
              <div className={lbl}>{x.epicentre}</div>
              <PointDepart seed={epicentre} arming={picking} onArm={() => setPicking(picking ? null : "shake")} onSeed={setEpicentre} />
              <Reglage label={d.param.magnitude} value={setup.magnitude} unit="" min={QUAKE_BOUNDS.magnitude[0]} max={QUAKE_BOUNDS.magnitude[1]} step={0.1} onChange={(v) => setSetup({ magnitude: v })} />
              <Reglage label={x.depth} value={setup.depthKm} unit="km" min={QUAKE_BOUNDS.depthKm[0]} max={QUAKE_BOUNDS.depthKm[1]} step={1} onChange={(v) => setSetup({ depthKm: v })} />
              <p className="text-[11.5px] leading-snug text-fg-3">{x.depth_hint}</p>
              <div role="group" aria-label={d.param.night} className="grid grid-cols-2 gap-2">
                {([false, true] as const).map((night) => (
                  <button
                    key={String(night)}
                    type="button"
                    aria-pressed={setup.night === night}
                    onClick={() => setSetup({ night })}
                    className={`min-h-11 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors lg:min-h-8 ${
                      setup.night === night ? "border-accent/50 bg-accent-fill/20 text-accent" : "border-line-strong bg-surface text-fg hover:bg-surface-3"
                    }`}
                  >
                    {night ? x.night : x.day}
                  </button>
                ))}
              </div>
              <p className="text-[11.5px] leading-snug text-fg-3">{x.night_hint}</p>
              <div className={lbl}>{x.replay}</div>
              <div className="grid grid-cols-2 gap-2">
                {KNOWN_QUAKES.map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    aria-pressed={known?.key === k.key}
                    className={`min-h-11 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors lg:min-h-8 ${
                      known?.key === k.key ? "border-accent/50 bg-accent-fill/20 text-accent" : "border-line-strong bg-surface text-fg hover:bg-surface-3"
                    }`}
                    onClick={() => {
                      playShake([k.epicentre[0], k.epicentre[1]], { ...k.setup });
                      // Un autre séisme, d'un seul geste : ses résultats sont en tête du panneau.
                      body.current?.scrollTo({ top: 0 });
                    }}
                  >
                    {x.known[k.key]}
                  </button>
                ))}
              </div>
              <p className="text-[11.5px] leading-snug text-fg-3">{x.replay_note}</p>
            </>
          )}
        </PanelSection>

        {/* ------------------------------------------------ la méthode */}
        <PanelSection title={common.sec_compute}>
          <Methode>{x.method}</Methode>
        </PanelSection>
      </PanelBody>

      {/* Une fiche porte son séisme : il n'y a rien à poser ni à effacer ici. */}
      {!locked && (
        <PanelFooter>
          {!epicentre && <p className="basis-full text-[12px] text-fg-3">{x.need_epicentre}</p>}
          {epicentre ? (
            <button type="button" className="btn-secondaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={clear}>
              {c.sim_reset}
            </button>
          ) : (
            <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" aria-pressed={picking} onClick={() => setPicking(picking ? null : "shake")}>
              <Icon path={UI_ICONS.target} size={14} />
              {picking ? t.sim_picking : x.pick}
            </button>
          )}
        </PanelFooter>
      )}
    </>
  );
}
