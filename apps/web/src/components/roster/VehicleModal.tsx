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

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import {
  ROSTER_LIMITS,
  VEHICLE_KINDS,
  VEHICLE_STATUSES,
  newVehicleBody,
  vehicleChangeBody,
  vehicleDraftOf,
  vehicleProblem,
  type VehicleDraft,
  type VehicleStatus,
  type VehicleView,
  type VehiclesView,
} from "@/lib/roster";
import { EngagementNote, HistoryList, VehicleStatusPill, failureText } from "@/components/roster/RosterParts";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, FactList, SelectField, TextField, type Signal } from "@/components/console";

const STATUS_SIGNAL: Record<VehicleStatus, Signal> = { available: "ok", engaged: "info", maintenance: "warn", out_of_service: "crit" };

export function VehicleModal({ view, vehicle, onClose }: { view: VehiclesView; vehicle: VehicleView | null; onClose: () => void }) {
  const m = useModules();
  const r = m.capacite.roster;
  const k = m.console.compose;
  const f = m.fenetres;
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
  const engaged = vehicle?.engagement ?? null;
  const holderName = (id: string) => view.holders.find((h) => h.id === id)?.name ?? view.holderName;

  const edit = (patch: Partial<VehicleDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const enregistrer = async () => {
    if (problem !== null || busy || (!nouveau && !change)) return;
    setBusy(true);
    setErreur(null);
    const res = nouveau ? await add(newVehicleBody(draft)) : await update(vehicle.id, change!);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, r, "vehicles", res.message));
      return;
    }
    const plate = draft.plate.trim().toUpperCase();
    showToast(nouveau ? tpl(r.added_vehicle, { plate }) : change?.holderId ? tpl(r.moved_vehicle, { plate, unit: holderName(draft.holderId) }) : tpl(r.saved_vehicle, { plate }));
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

  const eyebrow = tpl(f.eb.vehicles, { name: view.holderName });
  const title = vehicle ? tpl(r.vehicle_title, { plate: vehicle.plate }) : r.add_vehicle;
  const history = vehicle && <HistoryList card={vehicle} register="vehicles" headingId={`histoire-${vehicle.id}`} />;
  const sheet = vehicle && <ComposerSummary code={vehicle.plate} title={vehicle.model || r.vehicle_kind[vehicle.kind]} marks={<VehicleStatusPill status={vehicle.status} />} facts={[{ label: r.col_kind, value: r.vehicle_kind[vehicle.kind] }]} />;

  if (retrait && vehicle) {
    return (
      <ComposerModal
        danger
        size="lg"
        title={r.remove_vehicle}
        eyebrow={eyebrow}
        onClose={() => { setErreur(null); setRetrait(false); }}
        onSubmit={() => void retirer()}
        submitLabel={r.remove_yes}
        submitIcon={UI_ICONS.trash}
        busy={busy}
        error={erreur}
        preview={sheet}
      >
        <ComposerStep index={1} last title={title} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(r.remove_vehicle_confirm, { plate: vehicle.plate })}</p>
        </ComposerStep>
      </ComposerModal>
    );
  }

  // Sans le droit de modifier, la même fenêtre se lit.
  if (!editable && vehicle) {
    return (
      <ComposerModal size="lg" title={title} eyebrow={eyebrow} onClose={onClose} preview={sheet} footer={history}>
        <ComposerStep index={1} last title={k.s_identity} done>
          {engaged && <EngagementNote engagement={engaged} />}
          <FactList
            facts={[
              { label: r.f_holder[view.holderKind], value: holderName(vehicle.holderId) },
              { label: r.col_model, value: vehicle.model || "—" },
              ...(vehicle.note ? [{ label: r.col_note, value: <span dir="auto">{vehicle.note}</span> }] : []),
            ]}
          />
        </ComposerStep>
      </ComposerModal>
    );
  }

  return (
    <ComposerModal
      size="2xl"
      title={title}
      eyebrow={eyebrow}
      onClose={onClose}
      onSubmit={() => void enregistrer()}
      submitLabel={nouveau ? r.add : r.save}
      submitIcon={nouveau ? UI_ICONS.plus : UI_ICONS.check}
      busy={busy}
      error={erreur}
      checks={[
        { key: "required", label: f.ck.vehicle, ok: problem !== "required" },
        { key: "unique", label: f.ck.plate_free, ok: problem !== "duplicate" },
        ...(nouveau ? [] : [{ key: "change", label: k.check_change, ok: change !== null }]),
      ]}
      preview={
        <ComposerSummary
          code={draft.plate.trim().toUpperCase() || k.new_id}
          title={draft.model.trim() || (draft.kind ? r.vehicle_kind[draft.kind] : f.unnamed_vehicle)}
          marks={<VehicleStatusPill status={draft.status} />}
          facts={[
            { label: r.col_kind, value: draft.kind ? r.vehicle_kind[draft.kind] : "—" },
            { label: r.f_holder[view.holderKind], value: holderName(draft.holderId), signal: vehicle && draft.holderId !== vehicle.holderId ? "warn" : undefined },
          ]}
        />
      }
      extra={
        !nouveau && view.canRemove && !engaged ? (
          <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm text-red-700 dark:text-danger-400" onClick={() => { setErreur(null); setRetrait(true); }} disabled={busy}>
            <Icon path={UI_ICONS.trash} size={14} />
            {r.remove_vehicle}
          </button>
        ) : undefined
      }
      footer={history}
    >
      <ComposerStep index={1} title={k.s_identity} hint={f.hint.vehicle_identity} done={problem === null}>
        {engaged && <EngagementNote engagement={engaged} locked />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField code required label={r.col_plate} value={draft.plate} maxLength={ROSTER_LIMITS.id} hint={r.hint_unique} error={problem === "duplicate" ? r.duplicate_vehicle : null} onChange={(plate) => edit({ plate: plate.toUpperCase() })} />
          <SelectField label={r.col_kind} value={draft.kind} choose={r.f_kind_choose} onChange={(v) => edit({ kind: v as VehicleDraft["kind"] })} options={VEHICLE_KINDS.map((v) => ({ value: v, label: r.vehicle_kind[v] }))} />
          <TextField className="sm:col-span-2" label={r.col_model} value={draft.model} maxLength={ROSTER_LIMITS.text} onChange={(model) => edit({ model })} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={r.col_vstatus} hint={engaged ? r.engaged_lock : undefined} done>
        {engaged ? (
          <VehicleStatusPill status={draft.status} />
        ) : (
          <ChoiceTiles
            label={r.col_vstatus}
            hideLabel
            compact
            columns="grid-cols-1 min-[420px]:grid-cols-2"
            tiles={VEHICLE_STATUSES.map((v) => ({ value: v, title: r.vehicle_status[v], signal: STATUS_SIGNAL[v] }))}
            value={draft.status}
            onChange={(status) => edit({ status })}
          />
        )}
      </ComposerStep>
      {!nouveau && (
        <ComposerStep index={3} title={r.f_holder[view.holderKind]} hint={r.hint_transfer_vehicle} done>
          <SelectField hideLabel label={r.f_holder[view.holderKind]} value={draft.holderId} disabled={!!engaged} onChange={(holderId) => edit({ holderId })} options={view.holders.map((h) => ({ value: h.id, label: h.city ? `${h.name} — ${h.city}` : h.name }))} />
        </ComposerStep>
      )}
      <ComposerStep index={nouveau ? 3 : 4} last title={r.col_note} optional={k.optional} done={!!draft.note.trim()}>
        <AreaField hideLabel label={r.col_note} value={draft.note} rows={2} maxLength={ROSTER_LIMITS.note} onChange={(note) => edit({ note })} />
      </ComposerStep>
    </ComposerModal>
  );
}
