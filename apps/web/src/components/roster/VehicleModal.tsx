"use client";

// ============================================================================
// IRIS — la fiche d'un véhicule du parc d'une entité (ADR 0026, 0032)
//
// Sans véhicule : l'inscription. Avec : ses champs, son état, son entité (une
// autre entité de même nature le réaffecte), le retrait, son engagement en
// cours et l'historique de ses gestes. Un véhicule engagé garde son état, son
// entité et sa place jusqu'à la libération. Un compte qui ne peut pas modifier
// voit la fiche en lecture seule.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import {
  ROSTER_LIMITS,
  VEHICLE_KINDS,
  VEHICLE_STATUSES,
  newVehicleBody,
  vehicleChangeBody,
  vehicleDraftOf,
  vehicleProblem,
  type VehicleDraft,
  type VehicleView,
  type VehiclesView,
} from "@/lib/roster";
import { EngagementNote, HistoryList, VehicleStatusPill, failureText } from "@/components/roster/RosterParts";
import { Champ } from "@/components/roster/MemberModal";

export function VehicleModal({ view, vehicle, onClose }: { view: VehiclesView; vehicle: VehicleView | null; onClose: () => void }) {
  const r = useModules().capacite.roster;
  const t = useDict();
  const uid = useId();
  const add = useArgos((s) => s.addVehicle);
  const update = useArgos((s) => s.updateVehicle);
  const remove = useArgos((s) => s.removeVehicle);
  const showToast = useArgos((s) => s.showToast);

  const [draft, setDraft] = useState<VehicleDraft>(() => vehicleDraftOf(view.holderId, vehicle));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [retrait, setRetrait] = useState(false);

  const nouveau = vehicle === null;
  const editable = nouveau ? view.canAdd : view.canEdit;
  const autres = view.vehicles.filter((v) => v.id !== vehicle?.id).map((v) => v.plate);
  const problem = vehicleProblem(draft, autres);
  const change = vehicle ? vehicleChangeBody(vehicle, draft) : null;
  const pret = problem === null && (nouveau || change !== null);
  const engaged = vehicle?.engagement ?? null;

  const edit = (patch: Partial<VehicleDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || busy) return;
    setBusy(true);
    setErreur(null);
    const res = nouveau ? await add(newVehicleBody(draft)) : await update(vehicle.id, change!);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "vehicles", res.message));
      return;
    }
    const plate = draft.plate.trim().toUpperCase();
    const entite = view.holders.find((h) => h.id === draft.holderId)?.name ?? draft.holderId;
    showToast(nouveau ? tpl(r.added_vehicle, { plate }) : change?.holderId ? tpl(r.moved_vehicle, { plate, unit: entite }) : tpl(r.saved_vehicle, { plate }));
    onClose();
  };

  const retirer = async () => {
    if (!vehicle || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await remove(vehicle.id);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "vehicles", res.message));
      return;
    }
    showToast(r.removed_vehicle);
    onClose();
  };

  const indice = problem === "required" ? r.required_vehicle : problem === "duplicate" ? r.duplicate_vehicle : !nouveau && editable && change === null ? r.unchanged : null;

  return (
    <Modal open title={nouveau ? r.add_vehicle : tpl(r.vehicle_title, { plate: vehicle.plate })} onClose={fermer} size="md">
      <div className="flex flex-col gap-5">
        {engaged && <EngagementNote engagement={engaged} locked={editable} />}

        {!editable && vehicle && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Champ label={r.col_plate} value={vehicle.plate} mono />
            <div className="min-w-0">
              <dt className="surtitre">{r.col_vstatus}</dt>
              <dd className="mt-1"><VehicleStatusPill status={vehicle.status} /></dd>
            </div>
            <Champ label={r.col_kind} value={r.vehicle_kind[vehicle.kind]} />
            <Champ label={r.col_model} value={vehicle.model || "—"} />
            <div className="col-span-2"><Champ label={r.f_holder[view.holderKind]} value={view.holders.find((h) => h.id === vehicle.holderId)?.name ?? view.holderName} /></div>
            {vehicle.note && <div className="col-span-2"><Champ label={r.col_note} value={vehicle.note} /></div>}
          </dl>
        )}

        {editable && (
          <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${uid}-plate`} className={LABEL}>{r.col_plate}</label>
                <input
                  id={`${uid}-plate`}
                  dir="ltr"
                  className={`${FIELD} font-mono uppercase placeholder:font-sans`}
                  value={draft.plate}
                  maxLength={ROSTER_LIMITS.id}
                  autoComplete="off"
                  required
                  onChange={(e) => edit({ plate: e.target.value })}
                />
                <p className={HINT}>{r.hint_unique}</p>
              </div>
              <div>
                <label htmlFor={`${uid}-kind`} className={LABEL}>{r.col_kind}</label>
                <select id={`${uid}-kind`} className={FIELD} value={draft.kind} required onChange={(e) => edit({ kind: e.target.value as VehicleDraft["kind"] })}>
                  {draft.kind === "" && <option value="" disabled>{r.f_kind_choose}</option>}
                  {VEHICLE_KINDS.map((k) => (
                    <option key={k} value={k}>{r.vehicle_kind[k]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-model`} className={LABEL}>{r.col_model}</label>
                <input id={`${uid}-model`} dir="auto" className={FIELD} value={draft.model} maxLength={ROSTER_LIMITS.text} autoComplete="off" onChange={(e) => edit({ model: e.target.value })} />
              </div>
              <div>
                <label htmlFor={`${uid}-status`} className={LABEL}>{r.col_vstatus}</label>
                <select id={`${uid}-status`} className={FIELD} value={draft.status} disabled={!!engaged} onChange={(e) => edit({ status: e.target.value as VehicleDraft["status"] })}>
                  {VEHICLE_STATUSES.map((s) => (
                    <option key={s} value={s}>{r.vehicle_status[s]}</option>
                  ))}
                </select>
              </div>
              {!nouveau && (
                <div className="sm:col-span-2">
                  <label htmlFor={`${uid}-holder`} className={LABEL}>{r.f_holder[view.holderKind]}</label>
                  <select id={`${uid}-holder`} className={FIELD} value={draft.holderId} disabled={!!engaged} onChange={(e) => edit({ holderId: e.target.value })}>
                    {view.holders.map((h) => (
                      <option key={h.id} value={h.id}>{h.city ? `${h.name} — ${h.city}` : h.name}</option>
                    ))}
                  </select>
                  <p className={HINT}>{r.hint_transfer_vehicle}</p>
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-note`} className={LABEL}>{r.col_note}</label>
                <textarea id={`${uid}-note`} dir="auto" rows={2} className={`${FIELD} resize-y`} value={draft.note} maxLength={ROSTER_LIMITS.note} onChange={(e) => edit({ note: e.target.value })} />
              </div>
            </div>

            {indice && <p className={`${HINT} mt-0`}>{indice}</p>}
            {erreur && !retrait && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!nouveau && view.canRemove && !retrait && !engaged && (
                <button
                  type="button"
                  className="btn-discret me-auto text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]"
                  onClick={() => { setErreur(null); setRetrait(true); }}
                  disabled={busy}
                >
                  <Icon path={UI_ICONS.trash} size={14} />
                  {r.remove_vehicle}
                </button>
              )}
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
                <Icon path={nouveau ? UI_ICONS.plus : UI_ICONS.check} size={14} />
                {nouveau ? r.add : r.save}
              </button>
            </div>
          </form>
        )}

        {retrait && vehicle && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(r.remove_vehicle_confirm, { plate: vehicle.plate })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => { setErreur(null); setRetrait(false); }} disabled={busy}>
                {t.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {r.remove_yes}
              </button>
            </div>
          </div>
        )}

        {vehicle && <HistoryList card={vehicle} register="vehicles" headingId={`${uid}-history`} />}
      </div>
    </Modal>
  );
}
