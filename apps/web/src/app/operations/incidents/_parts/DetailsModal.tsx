"use client";

import { useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { ComposerSummary, RecordAction, RecordModal, recordActionClass } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { hazardLabel, nrbcFamilyLabel, sevBadge, stBadge, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident, SubIncident, WeatherForecast } from "@/lib/types";
import { predictIncidentEvolution, type IncidentEvolution } from "@/lib/ai/risk/incidentEvolution";
import { IncidentEvolutionCard } from "@/components/incidents/IncidentEvolutionCard";
import { DispositifSummary } from "@/components/command/DispositifSummary";
import { HazardFacts } from "@/components/incidents/hazard/HazardFacts";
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
import { useUnitsInPlace } from "@/lib/useUnitsInPlace";

/** Modale de détails enrichie (bilan humain, moyens, personnel, véhicules, sous-incidents + IA évolution). */
export function DetailsModal({ incident: initial, onClose, onMap, onEdit, onSub, onVictims }: { incident: Incident; onClose: () => void; /** Absent : la carte n'est pas ouverte à ce compte. */ onMap?: (id: string) => void; onEdit?: (inc: Incident) => void; onSub: (inc: Incident, sub?: SubIncident, remove?: boolean) => void; onVictims?: (inc: Incident) => void }) {
  const t = useDict();
  const m = useModules();
  const dt = m.operations.detail;
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const units = useUnitsInPlace();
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
  const showPlume = useArgos((s) => s.showPlume);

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
  const second = "btn-secondaire cible-tactile text-xs";
  const chip = "rounded-md bg-surface-3 px-2 py-1 text-xs font-medium text-fg";

  return (
    <RecordModal
      size="2xl"
      title={`${incident.id} — ${incident.titre}`}
      eyebrow={m.fenetres.eb.incident_record}
      onClose={onClose}
      summary={
        <ComposerSummary
          code={incident.id}
          title={incident.titre}
          marks={
            <>
              <Badge type={sev.type} label={sev.label} />
              <Badge type={st.type} label={st.label} />
            </>
          }
          facts={[
            { label: t.h_typev, value: typeLabel(incident.type, incidentTypes, lang) },
            { label: t.col_region, value: <span dir="auto">{incident.region}</span> },
            { label: t.col_time, value: formatIncidentTime(incident) },
            ...(incident.adresse ? [{ label: m.operations.blocks.address, value: <span dir="auto">{incident.adresse}</span> }] : []),
            { label: t.f_coords, value: <bdi dir="ltr" className="font-mono text-xs">{llTxt(incident.ll)}</bdi> },
          ]}
        />
      }
      actions={
        <>
          <RecordAction tone="main" icon={NAV_ICONS.dashboard} label={t.idash_open} href={incidentHref(incident.id)} />
          {onMap && <RecordAction icon={UI_ICONS.map} label={t.to_map} onClick={() => onMap(incident.id)} />}
          {onVictims && <TollButton className={recordActionClass()} onClick={() => onVictims(incident)} />}
          {onEdit && <RecordAction icon={UI_ICONS.edit} label={t.act_edit} onClick={() => onEdit(incident)} />}
        </>
      }
    >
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
              <Pill tone="gray" label={tpl(dt.nrbc_family, { code: incident.nrbc.family, name: nrbcFamilyLabel(incident.nrbc.family, t) })} />
            </h3>
            {incident.nrbc.family === "C" && onMap && (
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
          <HazardFacts nrbc={incident.nrbc} />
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

      <SubIncidentSection incident={incident} onAdd={() => onSub(incident)} onEdit={(sub) => onSub(incident, sub)} onRemove={(sub) => onSub(incident, sub, true)} />
    </RecordModal>
  );
}
