"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { sevBadge, stBadge, typeLabel, hazardLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident, WeatherForecast } from "@/lib/types";
import { predictIncidentEvolution, type IncidentEvolution } from "@/lib/ai/risk/incidentEvolution";
import { IncidentEvolutionCard } from "@/components/incidents/IncidentEvolutionCard";
import { DispositifSummary } from "@/components/command/DispositifSummary";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { TollButton } from "@/components/incidents/victims/TollButton";
import { TollFigures } from "@/components/incidents/TollFigures";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { MICRO, llTxt } from "@/app/operations/incidents/_parts/shared";
import { Detail } from "@/app/operations/incidents/_parts/Detail";
import { SubIncidentSection } from "@/app/operations/incidents/_parts/SubIncidentSection";
import { formatIncidentTime } from "@/lib/derive";
import { incidentHref } from "@/lib/nav";
import { unitsOn } from "@/lib/engagements";

/** Modale de détails enrichie (bilan humain, moyens, personnel, véhicules, sous-incidents + IA évolution). */
export function DetailsModal({ incident: initial, onClose, onMap, onEdit, onAddSub, onVictims }: { incident: Incident; onClose: () => void; onMap: (id: string) => void; onEdit?: (inc: Incident) => void; onAddSub: (inc: Incident) => void; onVictims?: (inc: Incident) => void }) {
  const t = useDict();
  const m = useModules();
  const dt = m.operations.detail;
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const units = useArgos((s) => s.units);
  const engagements = useArgos((s) => s.engagements);
  const hospitals = useArgos((s) => s.hospitals);
  const allIncidents = useArgos((s) => s.incidents);
  const quakes = useArgos((s) => s.quakes);
  const dashStats = useArgos((s) => s.dashStats);
  // Lecture de la version VIVE de l'incident (mise à jour après ajout/retrait
  // d'un sous-incident) ; repli sur l'instantané passé en prop.
  const incident = useArgos((s) => s.incidents.find((i) => i.id === initial.id)) ?? initial;
  const engagedIds = unitsOn(incident, engagements);
  const engUnits = units.filter((u) => engagedIds.includes(u.id));
  const engHosps = hospitals.filter((h) => incident.responders?.hospitals.includes(h.id));
  const personnel = engUnits.reduce((n, u) => n + u.eff, 0);
  const amb = engHosps.reduce((n, h) => n + h.amb, 0);
  const heli = engHosps.reduce((n, h) => n + h.heli, 0);
  const hasResp = engUnits.length > 0 || engHosps.length > 0;

  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [wxLoading, setWxLoading] = useState(false);
  const [wxTried, setWxTried] = useState(false);

  // Volet NRBC : catalogue tiré au besoin pour résoudre la substance déclarée.
  const nrbcSubstances = useArgos((s) => s.nrbcSubstances);
  const ensureNrbcSubstances = useArgos((s) => s.ensureNrbcSubstances);
  const showPlume = useArgos((s) => s.showPlume);
  const nrbcSubstanceId = incident.nrbc?.substanceId;
  useEffect(() => {
    if (nrbcSubstanceId) void ensureNrbcSubstances();
  }, [nrbcSubstanceId, ensureNrbcSubstances]);
  const nrbcSub = nrbcSubstanceId ? nrbcSubstances.find((s) => s.id === nrbcSubstanceId) : undefined;
  // Même défaut prudent que l'API : sans ampleur déclarée, le grand déversement.
  const nrbcDist = nrbcSub ? (incident.nrbc?.spill === "small" ? nrbcSub.small : nrbcSub.large) : undefined;

  // Chargement lazy de la météo pour l'incident (une seule fois à l'ouverture).
  if (!wxTried && incident?.ll) {
    setWxTried(true);
    setWxLoading(true);
    const [lng, lat] = incident.ll;
    // La météo du point est servie sous `seismic:view` : sans elle, pas d'appel.
    void loadMyPermissions()
      .then((perms) => (mayRead(perms, "seismic:view") ? api.getWeatherForecast(lat, lng) : null))
      .then((res) => {
        if (res && res.data) setWeather(res.data);
      })
      .catch(() => { /* on reste sur weather=null, l'évolution fonctionne quand même */ })
      .finally(() => setWxLoading(false));
  }

  const evolution = useMemo<IncidentEvolution | null>(() => {
    if (!incident) return null;
    try {
      return predictIncidentEvolution({
        incident,
        allIncidents,
        hospitals,
        units,
        dashStats,
        quakes,
        weather: weather ?? null,
      });
    } catch {
      return null;
    }
  }, [incident, allIncidents, hospitals, units, dashStats, quakes, weather]);

  const sev = sevBadge(incident.sev, t);
  const st = stBadge(incident.st, t);
  const n = useFormat().n;
  const famille = incident.nrbc
    ? incident.nrbc.family === "N" ? t.nrbc_fam_n : incident.nrbc.family === "R" ? t.nrbc_fam_r : incident.nrbc.family === "B" ? t.nrbc_fam_b : t.nrbc_fam_c
    : "";
  // Une seule action principale dans la boîte : ouvrir le tableau de bord.
  const second = "btn-secondaire cible-tactile text-xs";
  const chip = "rounded-md bg-surface-3 px-2 py-1 text-xs font-medium text-fg";

  return (
    <Modal open title={`${incident.id} — ${incident.titre}`} onClose={onClose} size="xl">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
          <Badge type={sev.type} label={sev.label} />
          <Badge type={st.type} label={st.label} />
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <button type="button" className={second} onClick={() => onMap(incident.id)}><Icon path={UI_ICONS.map} size={14} /> {t.to_map}</button>
            {onVictims && (
              <TollButton className={second} onClick={() => onVictims(incident)} />
            )}
            {onEdit && (
              <button type="button" className={second} onClick={() => onEdit(incident)}><Icon path={UI_ICONS.edit} size={14} /> {t.act_edit}</button>
            )}
            <Link href={incidentHref(incident.id)} className="btn-primaire cible-tactile text-xs"><Icon path={NAV_ICONS.dashboard} size={14} /> {t.idash_open}</Link>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Detail label={t.h_typev} value={typeLabel(incident.type, incidentTypes, lang)} />
          <Detail label={t.col_region} value={incident.region} />
          <Detail label={t.col_time} value={formatIncidentTime(incident)} />
          {incident.adresse && <Detail label={m.operations.blocks.address} value={incident.adresse} />}
          <Detail label={t.f_coords} value={<bdi dir="ltr" className="font-mono text-xs">{llTxt(incident.ll)}</bdi>} />
        </dl>

        {(incident.casualties || incident.militaryLosses) && (
          <section>
            <h3 className={`mb-1.5 ${MICRO}`}>{t.wz_casualties}</h3>
            <TollFigures incident={incident} />
            <MilitaryLosses losses={incident.militaryLosses} className="mt-1.5" />
          </section>
        )}

        {hasResp && (
          <section>
            <h3 className={`mb-1.5 ${MICRO}`}>{t.det_responders}</h3>
            <dl className="mb-2.5 grid grid-cols-3 gap-x-6 gap-y-3 text-sm">
              <Detail label={t.det_personnel} value={<span className="tabular-nums">{n(personnel)}</span>} />
              <Detail label={t.lbl_amb} value={<span className="tabular-nums">{n(amb)}</span>} />
              <Detail label={t.lbl_heli} value={<span className="tabular-nums">{n(heli)}</span>} />
            </dl>
            <ul className="flex flex-wrap gap-1.5">
              {engUnits.map((u) => (
                <li key={u.id} className={chip}>
                  <Icon path={NAV_ICONS.units} size={12} className="me-1 inline-block align-[-2px] text-fg-3" />
                  {u.nom} <span className="tabular-nums text-fg-2" title={t.det_personnel}>· {n(u.eff)}</span>
                </li>
              ))}
              {engHosps.map((h) => (
                <li key={h.id} className={chip}>
                  <Icon path={UI_ICONS.hospitals} size={12} className="me-1 inline-block align-[-2px] text-fg-3" />
                  {h.nom}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* === VOLET NRBC : substance, distances ERG, accès au panache === */}
        {incident.nrbc && (
          <section className="rounded-xl border border-line bg-surface-2 p-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                {/* Le pictogramme RÉGLEMENTAIRE plutôt qu'un glyphe maison :
                    c'est le symbole que porte le fût sur le terrain. */}
                <HazardIcon kind={FAMILY_PICTOGRAM[incident.nrbc.family]} size={20} label={hazardLabel(FAMILY_PICTOGRAM[incident.nrbc.family], t)} />
                {t.nrbc_title}
                <Pill tone="gray" label={tpl(dt.nrbc_family, { code: incident.nrbc.family, name: famille })} />
              </h3>
              {incident.nrbc.family === "C" && (
                <button
                  type="button"
                  className={second}
                  onClick={() => {
                    showPlume(incident.id);
                    onMap(incident.id);
                  }}
                >
                  <Icon path={UI_ICONS.nrbc} size={14} /> {t.nrbc_see_plume}
                </button>
              )}
            </div>
            {nrbcSub && nrbcDist ? (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <Detail
                  label={t.nrbc_substance}
                  value={
                    <span>
                      {nrbcSub.labels[lang]}{" "}
                      <span className="text-xs tabular-nums text-fg-2">
                        {tpl(dt.nrbc_codes, { un: nrbcSub.un ?? "—", guide: nrbcSub.ergGuide ?? "—" })}
                      </span>
                    </span>
                  }
                />
                <Detail
                  label={t.nrbc_spill}
                  value={incident.nrbc.spill === "small" ? t.nrbc_spill_small : t.nrbc_spill_large}
                />
                <Detail label={t.nrbc_iso} value={<span className="tabular-nums">{tpl(dt.meters, { n: nrbcDist.isolationM })}</span>} />
                <Detail label={t.nrbc_protect_day} value={<span className="tabular-nums">{tpl(dt.km, { n: nrbcDist.protectDayKm })}</span>} />
                <Detail label={t.nrbc_protect_night} value={<span className="tabular-nums">{tpl(dt.km, { n: nrbcDist.protectNightKm })}</span>} />
                {!nrbcSub.ergVerified && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-400 sm:col-span-2">
                    <Icon path={UI_ICONS.alert} size={13} className="shrink-0" />
                    {t.nrbc_unverified}
                  </p>
                )}
              </dl>
            ) : (
              incident.nrbc.family === "C" && (
                <p className="text-xs text-fg-2">{t.nrbc_substance_none}</p>
              )
            )}
          </section>
        )}

        {/* === SECTION IA · PRÉDICTION D'ÉVOLUTION === */}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className={`flex items-center gap-1.5 ${MICRO}`}>
              <Icon path={UI_ICONS.activity} size={13} className="text-fg-3" />
              {dt.ai_title}
            </h3>
            <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-fg-3" aria-live="polite">
              {wxLoading ? <span>{dt.wx_loading}</span> : weather ? <span>{tpl(dt.wx_loaded, { code: weather.current.code })}</span> : <span>{dt.wx_none}</span>}
              <span aria-hidden>·</span>
              <span className="tabular-nums">{tpl(dt.quakes, { n: quakes.length })}</span>
            </p>
          </div>
          {evolution ? (
            <IncidentEvolutionCard ev={evolution} />
          ) : (
            <p className="rounded-xl border border-dashed border-line-strong p-3 text-xs text-fg-2">{dt.ai_unavailable}</p>
          )}
        </section>

        {/* Qui conduit cette opération ; la composer se fait sur la fiche entière. */}
        <DispositifSummary incident={incident} />

        <SubIncidentSection incident={incident} onAdd={() => onAddSub(incident)} />
      </div>
    </Modal>
  );
}
