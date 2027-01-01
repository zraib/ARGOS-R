"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Curseur, Encart, Methode, PointDepart, Reglage, fixe, lbl } from "@/components/map/parts/simui";
import { Fact, KeepResult, ScenarioLock } from "@/components/simulation/parts";
import { SubstanceSheetModal } from "@/components/substances/SubstanceSheetModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { isPlumeCandidate } from "@/lib/derive";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { hazardLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { NRBC_LEVEL_COLOR } from "@/lib/map/palette";
import { cardinal } from "@/lib/map/wind";
import { LEAK_BOUNDS, LOW_WIND_KMH, downwindDeg, hasErg, leadOf, reached, resultOf, zoneAt, type LeakPlace, type PlumeLevel, type PlumeModel } from "@/lib/nrbc/leak";
import { stationPlaces } from "@/lib/sim/places";
import { useArgos, useDict, useModules } from "@/lib/store";

// ============================================================================
// Le panneau du panache chimique (ADR 0005, ADR 0105).
//
// Un panache se trace pour une HYPOTHÈSE — un point, une substance, une
// ampleur, un vent qu'on donne — ou pour un INCIDENT en cours, avec le vent de
// la prévision. Ce sont les mêmes gabarits ; le panneau dit lequel des deux on
// regarde, et ne montre que ses réglages.
//
// Pour une hypothèse, le serveur répond à chaque réglage, sans bouton à
// presser. Les résultats se placent EN TÊTE : les distances du référentiel
// retenu, puis ce que ses zones contiennent de la station. Un gabarit est un
// périmètre de précaution : le panneau le dit, et ne chiffre ni concentration
// ni victimes.
// ============================================================================

export type PlumeMode = "leak" | "incident";

const LEVELS = ["danger", "protection", "vigilance"] as const;
/** Ce qu'on montre d'une liste avant « tout afficher ». */
const SHORT = 6;

/** La flèche pointe VERS où va le vent : c'est le sens de la dérive, pas la convention météo d'où il vient. */
function Arrow({ fromDeg }: { fromDeg: number }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 text-accent" style={{ transform: `rotate(${downwindDeg(fromDeg)}deg)` }}>
      <path d="M12 3v18 M6 9l6-6 6 6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Deux choix côte à côte, dont un est tenu. */
function Pair<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string; disabled?: boolean; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-8 ${
            value === o.value ? "border-accent/50 bg-accent-fill/20 text-accent" : "border-line-strong bg-surface text-fg hover:bg-surface-3"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PlumePanel({
  mode,
  onMode,
  onRegister,
}: {
  mode: PlumeMode;
  onMode: (m: PlumeMode) => void;
  /** Inscrire cette hypothèse au registre des scénarios. */
  onRegister: () => void;
}) {
  const x = useModules().simu.plume;
  const forId = useArgos((s) => s.leakFor);
  const candidates = useArgos((s) => s.incidents.filter(isPlumeCandidate).length);
  const shownIncident = useArgos((s) => s.plumeIncidentId !== null);
  // Une fiche se joue seule ; sans incident chimique en cours, il n'y a qu'une hypothèse à tracer.
  const choice = forId === null && (candidates > 0 || shownIncident || mode === "incident");
  const head = choice ? (
    <Pair<PlumeMode>
      label={x.mode}
      value={mode}
      options={[
        { value: "leak", label: x.mode_leak },
        { value: "incident", label: x.mode_incident },
      ]}
      onChange={onMode}
    />
  ) : null;
  return mode === "incident" ? <IncidentPlume head={head} /> : <LeakPlume head={head} onRegister={onRegister} />;
}

/** « Lire la fiche » : la fiche de la substance s'ouvre par-dessus le simulateur, sans le quitter (ADR 0109). */
function ReadSheet({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn-discret min-h-11 self-start px-0 text-[12px] text-accent hover:text-accent lg:min-h-7" onClick={onClick}>
      <Icon path={UI_ICONS.file} size={13} />
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Une hypothèse
// ---------------------------------------------------------------------------

function LeakPlume({ head, onRegister }: { head: React.ReactNode; onRegister: () => void }) {
  const t = useDict();
  const m = useModules();
  const x = m.simu.plume;
  const common = m.simu.model;
  const d = m.simu.scen;
  const c = m.carte;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const point = useArgos((s) => s.leakPoint);
  const picking = useArgos((s) => s.simPicking === "leak");
  const setup = useArgos((s) => s.leakSetup);
  const run = useArgos((s) => s.leakRun);
  const busy = useArgos((s) => s.leakBusy);
  const failed = useArgos((s) => s.leakFailed);
  const wanted = useArgos((s) => s.leakLead);
  const forId = useArgos((s) => s.leakFor);
  const scenario = useArgos((s) => (forId ? (s.scenariosRegister?.scenarios.find((k) => k.id === forId) ?? null) : null));
  const saved = useArgos((s) => s.leakSaved);
  const setSaved = useArgos((s) => s.markLeakSaved);
  const setPicking = useArgos((s) => s.setSimPicking);
  const setPoint = useArgos((s) => s.setLeakPoint);
  const setSetup = useArgos((s) => s.setLeakSetup);
  const setLead = useArgos((s) => s.setLeakLead);
  const rerun = useArgos((s) => s.runLeak);
  const clear = useArgos((s) => s.clearLeak);
  const playScenario = useArgos((s) => s.playLeakScenario);
  const recordResult = useArgos((s) => s.recordScenarioResult);
  const substances = useArgos((s) => s.nrbcSubstances);
  const ensureSubstances = useArgos((s) => s.ensureNrbcSubstances);
  const envelope = useArgos((s) => s.plumeEnvelope);
  const vigilanceOn = useArgos((s) => s.plumeVigilance);
  const smoke = useArgos((s) => s.plumeSmoke);
  const volume = useArgos((s) => s.plume3d);
  const setEnvelope = useArgos((s) => s.setPlumeEnvelope);
  const setVigilance = useArgos((s) => s.setPlumeVigilance);
  const setSmoke = useArgos((s) => s.setPlumeSmoke);
  const setVolume = useArgos((s) => s.setPlume3d);
  // Les lieux de la station : lus au magasin, cherchés dans les zones ici.
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const shelters = useArgos((s) => s.shelters);
  const cities = useArgos((s) => s.cities);
  const [allPlaces, setAllPlaces] = useState(false);
  /** La fiche de la substance, lue par-dessus le simulateur. */
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    void ensureSubstances();
  }, [ensureSubstances]);

  const km = (v: number) => tpl(d.unit.km, { v: f.n(v, { maximumFractionDigits: 1 }) });
  const metres = (v: number) => tpl(d.unit.m, { v: f.n(Math.round(v)) });
  const minutes = (mn: number) => (mn < 60 ? tpl(d.unit.min, { v: f.n(mn) }) : tpl(d.unit.h, { v: f.n(Math.round((mn / 60) * 10) / 10) }));

  const locked = forId !== null;
  /** Le calcul affiché est-il celui de l'hypothèse posée ? Pendant qu'une question est en route, non. */
  const current = run !== null && point !== null && JSON.stringify([run.point, run.setup]) === JSON.stringify([point, setup]);
  const lead: PlumeModel | null = run ? leadOf(run.view, wanted) : null;
  const erg = run ? hasErg(run.view) : false;
  const pois = useMemo(() => stationPlaces({ hospitals, units, incidents, engagements, shelters, cities }), [hospitals, units, incidents, engagements, shelters, cities]);
  const places = useMemo(() => (run && lead ? reached(run, lead, pois) : []), [run, lead, pois]);
  const substance = substances.find((s) => s.id === setup.substanceId) ?? null;
  // De quoi ouvrir la fiche : le catalogue d'abord ; à défaut, la substance que le serveur a rendue avec le calcul de cette hypothèse.
  const readable = substance ?? (run && run.setup.substanceId === setup.substanceId ? run.view.substance : null);
  const zone = (level: PlumeLevel) => (run && lead ? zoneAt(run.view, lead, level) : null);
  const danger = zone("danger");
  const protection = zone("protection");
  const vigilance = zone("vigilance");
  const toward = cardinal(downwindDeg(setup.windFromDeg), lang);

  // Un rejet posé place ses résultats en tête du panneau : on y remonte.
  const body = useRef<HTMLDivElement>(null);
  const shown = run !== null;
  useEffect(() => {
    if (shown) body.current?.scrollTo({ top: 0 });
  }, [shown]);

  const levelName: Record<PlumeLevel, string> = { danger: x.in_danger, protection: x.in_protection, vigilance: x.in_vigilance };
  const place = (p: LeakPlace) => (
    <li key={p.id} className="flex items-center gap-2 px-2.5 py-1.5">
      <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/20" style={{ background: NRBC_LEVEL_COLOR[p.level] }} />
      <span className="min-w-0 flex-1">
        {/* Le nom s'isole, mais s'aligne du côté de la langue de l'écran. */}
        <span className="block truncate text-[12.5px] font-medium text-fg">
          <bdi>{p.name}</bdi>
        </span>
        <span className="block truncate text-[11.5px] text-fg-3">
          {d.reach_kind[p.kind]} · {levelName[p.level]}
        </span>
      </span>
      <span className="shrink-0 text-end">
        <span className="block text-[12.5px] font-semibold tabular-nums text-fg">{km(p.km)}</span>
        {p.minutes !== null && p.minutes > 0 && <span className="block text-[11px] tabular-nums text-fg-3">{minutes(p.minutes)}</span>}
      </span>
    </li>
  );

  return (
    <>
      <PanelBody bodyRef={body}>
        {head}

        {/* ------------------------------------------------ résultats */}
        {run && lead && (
          <PanelSection
            title={common.sec_results}
            action={
              !current || busy ? (
                <span role="status" className="shrink-0 text-[11px] text-fg-3">
                  {c.nrbc_loading}
                </span>
              ) : undefined
            }
          >
            <dl className="grid grid-cols-2 gap-1.5">
              {lead === "erg" ? (
                <>
                  <Fact strong label={x.isolation} value={danger?.radiusKm ? metres(danger.radiusKm * 1000) : "—"} sub={x.all_around} />
                  <Fact strong label={x.protect} value={protection?.reachKm ? km(protection.reachKm) : "—"} sub={tpl(x.toward, { dir: toward, moment: run.setup.night ? t.nrbc_night : t.nrbc_day })} />
                </>
              ) : (
                <>
                  <Fact strong label={x.danger} value={danger?.radiusKm ? km(danger.radiusKm) : "—"} sub={x.all_around} />
                  {protection ? (
                    <Fact strong label={x.hazard} value={protection.reachKm ? km(protection.reachKm) : "—"} sub={tpl(x.sector, { dir: toward })} />
                  ) : (
                    <Fact strong label={x.watch} value={vigilance?.radiusKm ? km(vigilance.radiusKm) : "—"} sub={x.all_around} />
                  )}
                </>
              )}
            </dl>
            <Encart tone="warn">{x.caution}</Encart>
            {run.view.substance && !run.view.substance.ergVerified && lead === "erg" && <Encart>{t.nrbc_unverified}</Encart>}

            <div className={lbl}>{x.lead}</div>
            <Pair<PlumeModel>
              label={x.lead}
              value={lead}
              options={[
                { value: "erg", label: t.nrbc_model_erg, disabled: !erg, title: erg ? undefined : x.lead_no_erg },
                { value: "atp45", label: t.nrbc_model_atp45 },
              ]}
              onChange={(v) => setLead(v)}
            />
            <p className="text-[11.5px] leading-snug text-fg-3">{erg ? x.lead_both : x.lead_no_erg}</p>
          </PanelSection>
        )}
        {!run && point && (busy || !failed) && (
          <p role="status" className="text-[12px] text-fg-3">
            {c.nrbc_loading}
          </p>
        )}
        {failed && point && (
          <PanelSection>
            {/* Le calcul n'a rien rendu : on le dit, avec de quoi le relancer. */}
            <Encart tone="danger" role="alert">
              {c.nrbc_failed}
            </Encart>
            <button type="button" className="btn-secondaire min-h-11 w-full text-[13px] lg:min-h-9" onClick={() => void rerun()}>
              <Icon path={UI_ICONS.refresh} size={14} />
              {c.nrbc_retry}
            </button>
          </PanelSection>
        )}

        {/* ------------------------------------------------ garder le résultat */}
        {run && lead && (
          <KeepResult
            scenario={scenario}
            ready={current && !busy}
            saved={saved !== null && saved.run === run && saved.model === lead}
            hint={x.save_new_hint}
            onSave={(on) => recordResult(on.id, resultOf(run, lead, pois))}
            onSaved={() => setSaved(run, lead)}
            onRegister={onRegister}
          />
        )}

        {/* ------------------------------------------------ ce que les zones contiennent */}
        {run && lead && (
          <PanelSection title={x.sec_places} action={<span className="shrink-0 text-[11px] text-fg-3">{tpl(x.places_count, { n: f.n(places.length) })}</span>}>
            {places.length === 0 ? (
              <p className="text-[12px] text-fg-3">{x.places_none}</p>
            ) : (
              <>
                <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>{(allPlaces ? places : places.slice(0, SHORT)).map(place)}</ul>
                {places.length > SHORT && (
                  <button type="button" className="btn-discret min-h-11 self-start px-0 text-[12px] text-accent hover:text-accent lg:min-h-7" aria-expanded={allPlaces} onClick={() => setAllPlaces((v) => !v)}>
                    {allPlaces ? x.less : tpl(x.more, { n: f.n(places.length) })}
                  </button>
                )}
              </>
            )}
            <p className="text-[11.5px] leading-snug text-fg-3">{x.places_hint}</p>
          </PanelSection>
        )}

        {/* ------------------------------------------------ le rejet */}
        <PanelSection title={x.sec_source}>
          {forId !== null && <ScenarioLock id={forId} scenario={scenario} onLeave={() => playScenario(null)} />}
          {locked ? (
            <dl className="grid grid-cols-2 gap-1.5">
              <Fact
                label={x.point}
                value={point ? <bdi>{scenario?.place.label || `${f.n(point[1], { maximumFractionDigits: 4 })} · ${f.n(point[0], { maximumFractionDigits: 4 })}`}</bdi> : "—"}
                sub={scenario?.place.province ? <bdi>{scenario.place.province}</bdi> : undefined}
              />
              <Fact label={d.param.substanceName} value={<bdi>{substance?.labels[lang] || setup.substanceName || d.substance_none}</bdi>} sub={substance?.un ? <bdi dir="ltr">UN {substance.un}</bdi> : undefined} />
              <Fact label={d.param.spill} value={d.spill_kind[setup.spill]} sub={setup.night ? d.moment.night : d.moment.day} />
              <Fact label={t.nrbc_wind} value={tpl(d.unit.kmh, { v: f.n(setup.windKmh) })} sub={`${x.wind_from} ${cardinal(setup.windFromDeg, lang)} (${tpl(d.unit.deg, { v: f.n(setup.windFromDeg) })})`} />
              {readable && (
                <div className="col-span-2">
                  <ReadSheet label={x.read_sheet} onClick={() => setSheet(true)} />
                </div>
              )}
            </dl>
          ) : (
            <>
              <div className={lbl}>{x.point}</div>
              <PointDepart seed={point} arming={picking} onArm={() => setPicking(picking ? null : "leak")} onSeed={setPoint} />

              <label className="flex flex-col gap-1">
                <span className={lbl}>{d.param.substanceName}</span>
                <select
                  className={MAP_FIELD}
                  value={setup.substanceId ?? ""}
                  onChange={(e) => {
                    const picked = substances.find((s) => s.id === e.target.value);
                    setSetup({ substanceId: picked?.id ?? null, substanceName: picked?.labels[lang] ?? "" });
                  }}
                >
                  <option value="">{d.substance_none}</option>
                  {substances.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.un ? tpl(d.substance_option, { name: s.labels[lang], un: s.un }) : s.labels[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[11.5px] leading-snug text-fg-3">{substance ? (substance.small && substance.large ? d.substance_erg : d.substance_no_erg) : d.substance_hint}</p>
              {readable && <ReadSheet label={x.read_sheet} onClick={() => setSheet(true)} />}

              <div className={lbl}>{d.param.spill}</div>
              <Pair<"small" | "large"> label={d.param.spill} value={setup.spill} options={[{ value: "small", label: d.spill_kind.small }, { value: "large", label: d.spill_kind.large }]} onChange={(spill) => setSetup({ spill })} />
              <p className="text-[11.5px] leading-snug text-fg-3">{d.spill_what[setup.spill]}</p>

              <Reglage label={t.nrbc_wind} value={setup.windKmh} unit="km/h" min={LEAK_BOUNDS.windKmh[0]} max={LEAK_BOUNDS.windKmh[1]} step={1} onChange={(v) => setSetup({ windKmh: v })} />
              <Reglage label={`${x.wind_from} · ${cardinal(setup.windFromDeg, lang)}`} value={setup.windFromDeg} unit="°" min={LEAK_BOUNDS.windFromDeg[0]} max={LEAK_BOUNDS.windFromDeg[1]} step={1} onChange={(v) => setSetup({ windFromDeg: v })} />
              <div className={`flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] text-fg ${MAP_WELL}`}>
                <Arrow fromDeg={setup.windFromDeg} />
                <span className="min-w-0 flex-1">{setup.windKmh <= LOW_WIND_KMH ? x.wind_low : tpl(x.wind_to, { dir: toward })}</span>
              </div>

              <Pair<"day" | "night"> label={d.param.night} value={setup.night ? "night" : "day"} options={[{ value: "day", label: d.moment.day }, { value: "night", label: d.moment.night }]} onChange={(v) => setSetup({ night: v === "night" })} />
              <p className="text-[11.5px] leading-snug text-fg-3">{x.night_hint}</p>
            </>
          )}
        </PanelSection>

        {/* ------------------------------------------------ affichage */}
        {run && (
          <PanelSection title={c.sec_display}>
            <div className="flex flex-col">
              {vigilance && <SwitchRow label={t.nrbc_vigilance} on={vigilanceOn} onToggle={() => setVigilance(!vigilanceOn)} />}
              <SwitchRow label={t.nrbc_envelope} on={envelope} onToggle={() => setEnvelope(!envelope)} />
              <SwitchRow label={t.nrbc_smoke} on={smoke} onToggle={() => setSmoke(!smoke)} />
              <SwitchRow label={t.nrbc_volume} on={volume} onToggle={() => setVolume(!volume)} />
            </div>
          </PanelSection>
        )}

        {/* ------------------------------------------------ la méthode */}
        <PanelSection title={common.sec_compute}>
          <Methode>{x.method}</Methode>
        </PanelSection>
      </PanelBody>

      {/* Une fiche porte son rejet : il n'y a rien à poser ni à effacer ici. */}
      {!locked && (
        <PanelFooter>
          {!point && <p className="basis-full text-[12px] text-fg-3">{x.need_point}</p>}
          {point ? (
            <button type="button" className="btn-secondaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={clear}>
              {c.sim_reset}
            </button>
          ) : (
            <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" aria-pressed={picking} onClick={() => setPicking(picking ? null : "leak")}>
              <Icon path={UI_ICONS.target} size={14} />
              {picking ? t.sim_picking : x.pick}
            </button>
          )}
        </PanelFooter>
      )}
      {sheet && readable && <SubstanceSheetModal summary={readable} inPlume onClose={() => setSheet(false)} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Un incident en cours
// ---------------------------------------------------------------------------

/**
 * Sans panache affiché, la liste des incidents chimiques en cours ; avec un
 * panache, ses référentiels (combinables), l'enveloppe prudente, l'échéance
 * H+0…H+6 et sa lecture animée, l'affichage, le vent de la prévision, et les
 * zones calculées avec leurs distances.
 */
function IncidentPlume({ head }: { head: React.ReactNode }) {
  const t = useDict();
  const m = useModules();
  const c = m.carte;
  /** La fiche de la substance de l'incident, lue par-dessus le simulateur. */
  const [sheet, setSheet] = useState(false);
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidents = useArgos((s) => s.incidents);
  const plumeIncidentId = useArgos((s) => s.plumeIncidentId);
  const plumeData = useArgos((s) => s.plumeData);
  const plumeModels = useArgos((s) => s.plumeModels);
  const plumeEnvelope = useArgos((s) => s.plumeEnvelope);
  const plumeHour = useArgos((s) => s.plumeHour);
  const plumeBusy = useArgos((s) => s.plumeBusy);
  const plumeSteps = useArgos((s) => s.plumeSteps);
  const plumePlaying = useArgos((s) => s.plumePlaying);
  const plume3d = useArgos((s) => s.plume3d);
  const plumeSmoke = useArgos((s) => s.plumeSmoke);
  const plumeVigilance = useArgos((s) => s.plumeVigilance);
  const setPlumeModels = useArgos((s) => s.setPlumeModels);
  const setPlumeEnvelope = useArgos((s) => s.setPlumeEnvelope);
  const setPlumeHour = useArgos((s) => s.setPlumeHour);
  const setPlumePlaying = useArgos((s) => s.setPlumePlaying);
  const setPlume3d = useArgos((s) => s.setPlume3d);
  const setPlumeSmoke = useArgos((s) => s.setPlumeSmoke);
  const setPlumeVigilance = useArgos((s) => s.setPlumeVigilance);
  const showPlume = useArgos((s) => s.showPlume);
  const hidePlume = useArgos((s) => s.hidePlume);

  /** Incidents chimiques actifs : ceux dont un panache peut se calculer. */
  const candidats = useMemo(() => incidents.filter(isPlumeCandidate), [incidents]);
  const incident = incidents.find((i) => i.id === plumeIncidentId);

  // Aucun panache affiché : le panneau liste les incidents dont on peut le tracer.
  if (!plumeIncidentId) {
    return (
      <PanelBody>
        {head}
        {candidats.length === 0 ? (
          <EmptyState label={t.nrbc_none_active} />
        ) : (
          <PanelSection>
            <p className="text-[12.5px] leading-snug text-fg-2">{t.nrbc_pick}</p>
            <ul className="flex flex-col gap-1.5">
              {candidats.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => showPlume(i.id)}
                    className="group flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-start transition-colors hover:border-accent/50 hover:bg-surface-3"
                  >
                    {/* Le pictogramme dit la famille sans qu'il faille ouvrir la fiche. */}
                    {i.nrbc ? (
                      <HazardIcon kind={FAMILY_PICTOGRAM[i.nrbc.family]} size={22} className="shrink-0" label={hazardLabel(FAMILY_PICTOGRAM[i.nrbc.family], t)} />
                    ) : (
                      <Icon path={UI_ICONS.nrbc} size={16} className="shrink-0 text-accent" />
                    )}
                    {/* Titre et région viennent des données : chacun garde son sens de lecture, aligné sur celui de l'écran. */}
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate text-left text-[13px] font-semibold text-fg rtl:text-right">
                        {i.titre}
                      </span>
                      <span className="block truncate text-[11.5px] text-fg-3">
                        <bdi>{i.id}</bdi> · <bdi>{i.region}</bdi>
                      </span>
                    </span>
                    <Icon path={UI_ICONS.chevronRight} size={14} className="shrink-0 text-fg-3 transition-colors group-hover:text-accent rtl:rotate-180" />
                  </button>
                </li>
              ))}
            </ul>
          </PanelSection>
        )}
      </PanelBody>
    );
  }

  // Le référentiel primaire est celui que la carte remplit ; l'autre est tracé en tireté.
  const primaire = plumeModels.atp45 ? "atp45" : "erg";
  const zones = plumeData?.fc.features.map((z) => z.properties) ?? [];
  const sansSubstance = plumeData !== null && plumeData.substance === null;

  return (
    <>
      <PanelBody>
        {head}
        <Encart tone="warn">{t.nrbc_estimate}</Encart>

        {/* ------------------------------------------------ l'incident et sa substance */}
        <div className={`flex flex-col gap-0.5 px-2.5 py-2 ${MAP_WELL}`}>
          <div className="flex items-baseline justify-between gap-2">
            <span dir="auto" className="min-w-0 truncate text-[13px] font-semibold text-fg">
              {incident?.titre ?? plumeIncidentId}
            </span>
            <span className="shrink-0 font-mono text-[11.5px] text-fg-3">{plumeIncidentId}</span>
          </div>
          {plumeData?.substance && (
            <span className="truncate text-[12px] text-fg-2">
              {plumeData.substance.labels[lang]}
              {plumeData.substance.un && (
                <>
                  {" · "}
                  <bdi dir="ltr">UN {plumeData.substance.un}</bdi>
                </>
              )}
            </span>
          )}
          {plumeData?.substance && !plumeData.substance.ergVerified && (
            <span className="text-[11.5px] font-medium text-amber-800 dark:text-amber-400">{t.nrbc_unverified}</span>
          )}
          {plumeData?.substance && <ReadSheet label={m.simu.plume.read_sheet} onClick={() => setSheet(true)} />}
          {!plumeData && plumeBusy && (
            <span role="status" className="text-[12px] text-fg-3">
              {c.nrbc_loading}
            </span>
          )}
        </div>

        {/* ------------------------------------------------ échéance et lecture */}
        <PanelSection
          title={t.nrbc_hour}
          action={
            <span className="font-mono text-[13px] font-semibold tabular-nums text-accent">
              H+{plumeHour}
              {plumeBusy ? "…" : ""}
            </span>
          }
        >
          <Curseur value={plumeHour} min={0} max={6} step={1} label={t.nrbc_hour} onChange={setPlumeHour} />
          {/* Les sept échéances, graduées sous le curseur. */}
          <div aria-hidden="true" className="-mt-1 flex justify-between px-1 font-mono text-[10.5px] tabular-nums text-fg-3">
            {[0, 1, 2, 3, 4, 5, 6].map((h) => (
              <span key={h} className={h === plumeHour ? "font-semibold text-accent" : ""}>
                {h}
              </span>
            ))}
          </div>
        </PanelSection>

        {/* ------------------------------------------------ zones calculées */}
        <PanelSection title={c.sec_zones}>
          {plumeData ? (
            <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
              {LEVELS.map((niveau) => {
                const z = zones.filter((p) => p.level === niveau && (plumeEnvelope || p.model === primaire));
                const libelle = niveau === "danger" ? t.nrbc_lvl_danger : niveau === "protection" ? t.nrbc_lvl_protection : t.nrbc_lvl_vigilance;
                const masquee = niveau === "vigilance" && !plumeVigilance;
                // La plus grande distance du niveau : un rayon posé, ou une portée sous le vent.
                const rayon = Math.max(0, ...z.map((p) => p.radiusKm ?? 0));
                const portee = Math.max(0, ...z.map((p) => p.reachKm ?? 0));
                const distance = z.length === 0 ? c.nrbc_zone_none : masquee ? c.nrbc_zone_hidden : portee > 0 ? tpl(c.nrbc_zone_reach, { km: fixe(portee, 1) }) : rayon > 0 ? tpl(c.nrbc_zone_radius, { km: fixe(rayon, 1) }) : "—";
                return (
                  <li key={niveau} className={`flex items-center gap-2.5 px-2.5 py-1.5 ${z.length === 0 || masquee ? "text-fg-3" : "text-fg"}`}>
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/25"
                      style={{ background: plumeEnvelope ? NRBC_LEVEL_COLOR.danger : NRBC_LEVEL_COLOR[niveau] }}
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{libelle}</span>
                    <span className="shrink-0 text-[12px] tabular-nums">{distance}</span>
                  </li>
                );
              })}
            </ul>
          ) : plumeBusy ? (
            <p className="text-[12px] text-fg-3">{c.nrbc_loading}</p>
          ) : (
            // Le calcul n'a rien rendu : on le dit, avec de quoi le relancer.
            <>
              <Encart tone="danger" role="alert">
                {c.nrbc_failed}
              </Encart>
              <button type="button" className="btn-secondaire min-h-11 w-full text-[13px] lg:min-h-9" onClick={() => showPlume(plumeIncidentId)}>
                <Icon path={UI_ICONS.refresh} size={14} />
                {c.nrbc_retry}
              </button>
            </>
          )}
          {plumeData &&
            (plumeData.wind ? (
              <div className={`flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] text-fg ${MAP_WELL}`}>
                <Arrow fromDeg={plumeData.wind.fromDeg} />
                <span className="min-w-0 flex-1">
                  {tpl(c.nrbc_wind_line, { v: f.n(plumeData.wind.speedKmh), deg: f.n(plumeData.wind.fromDeg), moment: plumeData.wind.isDay ? t.nrbc_day : t.nrbc_night })}
                </span>
                {plumeData.wind.time && (
                  <bdi dir="ltr" className="shrink-0 font-mono text-[11px] tabular-nums text-fg-3">
                    {plumeData.wind.time.slice(11, 16)} UTC
                  </bdi>
                )}
              </div>
            ) : (
              <Encart>{t.nrbc_wind_na}</Encart>
            ))}
        </PanelSection>

        {/* ------------------------------------------------ référentiels */}
        <PanelSection title={t.nrbc_models}>
          <div className="flex flex-col">
            <SwitchRow label={t.nrbc_model_atp45} on={plumeModels.atp45} onToggle={() => setPlumeModels({ atp45: !plumeModels.atp45 })} />
            <SwitchRow
              label={t.nrbc_model_erg}
              on={plumeModels.erg}
              disabled={sansSubstance}
              title={sansSubstance ? t.nrbc_no_substance : undefined}
              onToggle={() => setPlumeModels({ erg: !plumeModels.erg })}
            />
            <SwitchRow label={t.nrbc_envelope} on={plumeEnvelope} onToggle={() => setPlumeEnvelope(!plumeEnvelope)} />
          </div>
          {sansSubstance && <p className="text-[11.5px] text-fg-3">{t.nrbc_no_substance}</p>}
        </PanelSection>

        {/* ------------------------------------------------ affichage */}
        {/* Fumée ou formes : le CONTOUR du gabarit reste tracé dans les deux cas —
            le nuage se regarde, la ligne se mesure. Le grand cercle de vigilance
            recouvre tout à l'échelle d'une ville : il se retire sans perdre le panache. */}
        <PanelSection title={c.sec_display}>
          <div className="flex flex-col">
            <SwitchRow label={t.nrbc_vigilance} on={plumeVigilance} onToggle={() => setPlumeVigilance(!plumeVigilance)} />
            <SwitchRow label={t.nrbc_smoke} on={plumeSmoke} onToggle={() => setPlumeSmoke(!plumeSmoke)} />
            <SwitchRow label={t.nrbc_volume} on={plume3d} onToggle={() => setPlume3d(!plume3d)} />
          </div>
        </PanelSection>
      </PanelBody>

      <PanelFooter>
        {/* La lecture n'est proposée qu'une fois les sept échéances préchargées :
            offrir une lecture qui n'a rien à lire serait pire que de l'empêcher. */}
        <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" disabled={plumeSteps.length === 0} onClick={() => setPlumePlaying(!plumePlaying)}>
          <Icon path={plumePlaying ? UI_ICONS.pause : UI_ICONS.play} size={14} strokeWidth={2.2} />
          {plumePlaying ? t.nrbc_stop : t.nrbc_play}
        </button>
        <button type="button" className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9" onClick={hidePlume}>
          {c.sim_reset}
        </button>
      </PanelFooter>
      {sheet && plumeData?.substance && <SubstanceSheetModal summary={plumeData.substance} inPlume onClose={() => setSheet(false)} />}
    </>
  );
}
