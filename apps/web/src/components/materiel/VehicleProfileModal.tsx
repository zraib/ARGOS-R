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
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { Champ, Chargement } from "@/components/opsnet/OpsnetParts";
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

  return (
    <Modal open title={titre} onClose={onClose} size="lg">
      {lecture.state === "loading" && <Chargement />}
      {lecture.state === "error" && <p className="text-sm text-fg-2">{d.p_error}</p>}
      {view && v && (
        <div className="flex flex-col gap-5">
          {v.engagement && <EngagementNote engagement={v.engagement} />}
          {current?.relief && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm text-fg">
              {tpl(d.p_relief, { h: hoursLabel(view.reliefHours, heures) })}
            </p>
          )}

          <section aria-labelledby={`${uid}-id`} className="flex flex-col gap-2">
            <h3 id={`${uid}-id`} className="surtitre">{d.p_identity}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Champ label={r.col_plate} mono>{v.plate}</Champ>
              <Champ label={d.p_kind}>{r.vehicle_kind[v.kind]}</Champ>
              <Champ label={d.p_model}>
                <bdi>{v.model || "—"}</bdi>
              </Champ>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.p_holder}</dt>
                <dd className="mt-0.5"><HolderCell name={v.holderName} city={v.holderCity} /></dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{d.p_status}</dt>
                <dd className="mt-1"><VehicleStatusPill status={v.status} /></dd>
              </div>
              {v.note && (
                <Champ label={d.p_note} className="col-span-2 sm:col-span-3">
                  <bdi>{v.note}</bdi>
                </Champ>
              )}
            </dl>
          </section>

          {(canAssign || canRelease) && (
            <div className="flex flex-wrap gap-2">
              {canAssign && (
                <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setGeste("assign")}>
                  <Icon path={UI_ICONS.target} size={14} />
                  {d.p_assign}
                </button>
              )}
              {canRelease && (
                <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setGeste("release")}>
                  <Icon path={UI_ICONS.check} size={14} />
                  {d.p_release}
                </button>
              )}
            </div>
          )}
          {!v.engagement && !isFree(v) && rights.canAssign && (
            <p className="text-xs text-fg-2">{tpl(d.p_not_free, { s: r.vehicle_status[v.status].toLocaleLowerCase() })}</p>
          )}

          <section aria-labelledby={`${uid}-past`} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`${uid}-past`} className="surtitre">{d.p_past}</h3>
              {view.engagements.length > 0 && <span className="text-xs text-fg-2">{tpl(d.p_hours, { h: hoursLabel(hoursOnIncidents(view.engagements), heures) })}</span>}
            </div>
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
          </section>

          <HistoryList card={v} register="vehicles" headingId={`${uid}-history`} />
        </div>
      )}

      {geste === "assign" && v && (
        <AssignModal
          picks={[pickOfVehicle(v)]}
          onClose={() => setGeste(null)}
          onDone={() => void load()}
        />
      )}
      {geste === "release" && releaseTarget && <ReleaseModal targets={[releaseTarget]} onClose={() => setGeste(null)} onDone={() => void load()} />}
    </Modal>
  );
}
