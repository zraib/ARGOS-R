"use client";

import { useMemo } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { EmptyState } from "@/components/ui/EmptyState";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { UI_ICONS } from "@/lib/icons";
import { hazardLabel } from "@/lib/helpers";
import { isPlumeCandidate } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NRBC_LEVEL_COLOR } from "@/lib/map/palette";
import { MAP_WELL } from "@/lib/map/overlay";
import { PanelBody, PanelFooter, PanelSection } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Curseur, Encart, fixe } from "@/components/map/parts/simui";

// ============================================================================
// Panneau du panache NRBC (ADR 0005).
//
// Sans panache affiché, il est le point d'entrée : il liste les incidents
// chimiques en cours et active le panache d'un clic (la carte vole alors vers
// l'incident au bon zoom). Avec un panache : référentiels (combinables),
// enveloppe prudente, échéance H+0…H+6 et lecture animée, affichage, vent, et
// les zones calculées avec leurs distances.
//
// Le bandeau « Estimation — pas une mesure » est permanent (doctrine
// d'honnêteté) : un gabarit de planification n'est jamais présenté comme une
// observation.
// ============================================================================

const NIVEAUX = ["danger", "protection", "vigilance"] as const;

export function NrbcPanel() {
  const t = useDict();
  const c = useModules().carte;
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

  // Aucun panache affiché : le panneau liste les incidents à simuler.
  if (!plumeIncidentId) {
    return (
      <PanelBody>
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
  const zones = plumeData?.fc.features.map((f) => f.properties) ?? [];
  const sansSubstance = plumeData !== null && plumeData.substance === null;

  return (
    <>
      <PanelBody>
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
              {NIVEAUX.map((niveau) => {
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
                {/* La flèche pointe VERS où va le vent (direction météo + 180°). */}
                <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 text-accent" style={{ transform: `rotate(${(plumeData.wind.fromDeg + 180) % 360}deg)` }}>
                  <path d="M12 3v18 M6 9l6-6 6 6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="min-w-0 flex-1">
                  {tpl(c.nrbc_wind_line, { v: f.n(plumeData.wind.speedKmh), deg: f.n(plumeData.wind.fromDeg), moment: plumeData.wind.isDay ? t.nrbc_day : t.nrbc_night })}
                </span>
                <bdi dir="ltr" className="shrink-0 font-mono text-[11px] tabular-nums text-fg-3">{plumeData.wind.time.slice(11, 16)} UTC</bdi>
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
    </>
  );
}
