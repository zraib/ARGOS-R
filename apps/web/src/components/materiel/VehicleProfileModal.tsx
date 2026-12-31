"use client";

// ============================================================================
// IRIS — la fiche d'un véhicule vue de la recherche des moyens (ADR 0032)
//
// Lue au serveur à l'ouverture (`/directory/means/vehicles/:id`) : le
// véhicule, son entité, son état, son engagement en cours, son historique et
// ses engagements passés avec leur durée (l'usure d'un véhicule se lit en
// heures sur incident). Un compte qui engage l'engage s'il est libre ; un
// compte qui libère le libère. Après un geste, la fiche se relit.
// ============================================================================

import { useCallback, useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { ComposerSummary, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { Chargement } from "@/components/opsnet/OpsnetParts";
import { EngagementNote, HistoryList, VehicleStatusPill } from "@/components/roster/RosterParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { useEngagementRights } from "@/components/registres/RegistresParts";
import { hoursLabel, isFree, pickOfVehicle, type ReleaseTarget, type VehicleProfileView } from "@/lib/registres";
import { hoursOnIncidents, pastEngagements } from "@/lib/materiel";
import { HolderCell } from "@/components/materiel/MaterielParts";

type Lecture = { state: "loading" } | { state: "error" } | { state: "ready"; view: VehicleProfileView };

export function VehicleProfileModal({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  const m = useModules();
  const d = m.materiel;
  const r = m.capacite.roster;
  const reg = m.registres;
  const fmt = useFormat();
  const uid = useId();
  const rights = useEngagementRights();
  const permissions = useArgos((s) => s.permissions);
  const [lecture, setLecture] = useState<Lecture>({ state: "loading" });
  const [geste, setGeste] = useState<"assign" | "release" | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.getVehicleProfile(vehicleId);
      setLecture(res.data ? { state: "ready", view: res.data } : { state: "error" });
    } catch {
      setLecture({ state: "error" });
    }
  }, [vehicleId]);

  useEffect(() => {
    void load();
  }, [load, permissions]);

  const view = lecture.state === "ready" ? lecture.view : null;
  const v = view?.vehicle ?? null;
  const titre = v ? tpl(d.profile_title, { plate: v.plate }) : d.p_loading;
  const heures = { h: reg.hours.h, d: reg.hours.d };
  const current = view?.engagements.find((e) => e.status === "open") ?? null;
  const past = view ? pastEngagements(view.engagements) : [];
  const canAssign = !!view?.canAssign && rights.canAssign && !!v && isFree(v);
  const canRelease = !!view?.canRelease && rights.canRelease && !!v?.engagement;
  const releaseTarget: ReleaseTarget | null =
    v?.engagement ? { id: v.engagement.engagementId, kind: "vehicle", label: v.plate, detail: v.model, incidentLabel: v.engagement.incidentLabel, qty: 1 } : null;
  const backLabel = (s: string | null) => (s ? (r.vehicle_status[s as keyof typeof r.vehicle_status] ?? s) : "—");

  // Un geste prend la place de la fiche : elle se relit, à jour, quand il est fini.
  if (geste === "assign" && v) return <AssignModal picks={[pickOfVehicle(v)]} onClose={() => setGeste(null)} onDone={() => void load()} />;
  if (geste === "release" && releaseTarget) return <ReleaseModal targets={[releaseTarget]} onClose={() => setGeste(null)} onDone={() => void load()} />;

  return (
    <RecordModal
      title={titre}
      eyebrow={m.fenetres.eb.vehicle}
      onClose={onClose}
      summary={
        v && (
          <ComposerSummary
            code={v.plate}
            title={<bdi>{v.model || r.vehicle_kind[v.kind]}</bdi>}
            marks={<VehicleStatusPill status={v.status} />}
            facts={[
              { label: d.p_kind, value: r.vehicle_kind[v.kind] },
              { label: d.p_holder, value: <HolderCell name={v.holderName} city={v.holderCity} /> },
            ]}
          />
        )
      }
      actions={
        <>
          {canAssign && <RecordAction tone="main" icon={UI_ICONS.target} label={d.p_assign} onClick={() => setGeste("assign")} />}
          {canRelease && <RecordAction tone="main" icon={UI_ICONS.check} label={d.p_release} onClick={() => setGeste("release")} />}
          {v && !v.engagement && !isFree(v) && rights.canAssign && <p className="text-xs leading-snug text-fg-2">{tpl(d.p_not_free, { s: r.vehicle_status[v.status].toLocaleLowerCase() })}</p>}
        </>
      }
    >
      {lecture.state === "loading" && <Chargement />}
      {lecture.state === "error" && <p className="text-sm text-fg-2">{d.p_error}</p>}
      {view && v && (
        <>
          {v.engagement && <EngagementNote engagement={v.engagement} />}
          {current?.relief && <RecordNote warn>{tpl(d.p_relief, { h: hoursLabel(view.reliefHours, heures) })}</RecordNote>}
          {v.note && (
            <RecordSection title={d.p_note}>
              <p dir="auto" className="whitespace-pre-line break-words text-[13px] leading-relaxed text-fg [text-align:match-parent]">{v.note}</p>
            </RecordSection>
          )}
          <RecordSection title={d.p_past} side={view.engagements.length > 0 && tpl(d.p_hours, { h: hoursLabel(hoursOnIncidents(view.engagements), heures) })}>
            {past.length === 0 ? (
            <p className="text-sm text-fg-3">{d.p_past_empty}</p>
          ) : (
            <ol className="flex flex-col">
              {past.map((e) => (
                <li key={e.id} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                  <p dir="auto" className="text-sm font-medium text-fg [text-align:match-parent]"><bdi>{e.incidentLabel}</bdi></p>
                  {e.mission && <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]"><bdi>{tpl(d.p_mission, { mission: e.mission })}</bdi></p>}
                  <p className="text-xs text-fg-3">
                    {tpl(d.p_period, { from: fmt.dayTime(e.assignedAt), to: e.releasedAt ? fmt.dayTime(e.releasedAt) : "—", d: hoursLabel(e.hours, heures) })}
                    {e.back && <> · {tpl(d.p_back, { s: backLabel(e.back) })}</>}
                    {e.releasedByName && <> · <bdi>{tpl(d.p_released_by, { name: e.releasedByName })}</bdi></>}
                  </p>
                </li>
              ))}
            </ol>
          )}
          </RecordSection>
          <HistoryList card={v} register="vehicles" headingId={`${uid}-history`} />
        </>
      )}
    </RecordModal>
  );
}
