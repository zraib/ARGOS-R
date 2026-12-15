"use client";

// ============================================================================
// IRIS — inscrire ou modifier un mouvement de transport
//
// On rattache le mouvement à une opération en cours, on dit sa nature, d'où il
// part et où il va (un lieu connu remplit sa position), combien de temps le
// trajet doit prendre, avec quels véhicules nommés et quoi il porte. Inscrit,
// il est prévu, ou parti à l'instant. L'auteur et l'heure sont ceux du serveur.
// Un mouvement parti ne change plus de durée : son arrivée se corrige par un
// point de situation.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import {
  TRANSPORT_KINDS,
  TRANSPORT_LIMITS,
  knownPlaces,
  matchPlace,
  movementChanges,
  movementDraftOf,
  movementProblem,
  newMovementBody,
  type FleetVehicle,
  type KnownPlace,
  type MovementDraft,
  type PlaceDraft,
  type TransportMovement,
} from "@/lib/transport";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { transportFailureText, type TransportDict } from "./MovementParts";

export function MovementFormModal({
  open,
  movement,
  defaultIncident,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Le mouvement à modifier ; absent pour en inscrire un. */
  movement: TransportMovement | null;
  /** L'opération choisie sur le bureau, proposée d'abord. */
  defaultIncident: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  // Une saisie neuve à chaque ouverture : le formulaire est remonté.
  if (!open) return null;
  return <Form movement={movement} defaultIncident={defaultIncident} onClose={onClose} onSaved={onSaved} />;
}

function Form({
  movement,
  defaultIncident,
  onClose,
  onSaved,
}: {
  movement: TransportMovement | null;
  defaultIncident: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const tr = useModules().conduite.transport;
  const t = useDict();
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const cities = useArgos((s) => s.cities);
  const fleet = useArgos((s) => s.transportBoard?.fleet ?? EMPTY_FLEET);
  const createTransport = useArgos((s) => s.createTransport);
  const updateTransport = useArgos((s) => s.updateTransport);
  const showToast = useArgos((s) => s.showToast);

  const enCours = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);
  const places = useMemo(
    () => knownPlaces({ incidents: enCours, hospitals, units, cities }),
    [enCours, hospitals, units, cities],
  );
  const firstIncident = enCours.some((i) => i.id === defaultIncident) ? defaultIncident : enCours.length === 1 ? enCours[0].id : "";
  const [draft, setDraft] = useState<MovementDraft>(() => movementDraftOf(movement ?? undefined, firstIncident));
  const [departNow, setDepartNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const edit = (patch: Partial<MovementDraft>) => {
    setErreur(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const nouveau = movement === null;
  const enRoute = movement?.status === "en_route";
  const problem = movementProblem(draft);
  const changes = movement ? movementChanges(draft, movement) : null;
  const unchanged = changes !== null && Object.keys(changes).length === 0;
  const indice = problem ? PROBLEM_TEXT[problem](tr) : unchanged ? tr.nothing_changed : null;

  const fermer = () => {
    if (busy) return;
    onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (problem || busy || unchanged) return;
    setBusy(true);
    setErreur(null);
    if (movement) {
      const r = await updateTransport(movement.id, changes!);
      setBusy(false);
      if (!r.ok) return setErreur(transportFailureText(r, tr));
      showToast(tpl(tr.saved, { id: movement.id }));
      onSaved(movement.id);
      return;
    }
    const r = await createTransport(newMovementBody(draft, departNow));
    setBusy(false);
    if (!r.ok) return setErreur(transportFailureText(r, tr));
    showToast(tpl(tr.created, { id: r.id ?? "" }));
    if (r.id) onSaved(r.id);
    else onClose();
  };

  const toggleVehicle = (id: string, on: boolean) =>
    edit({ vehicleIds: on ? [...draft.vehicleIds, id] : draft.vehicleIds.filter((x) => x !== id) });

  return (
    <Modal open title={nouveau ? tr.form_new : tpl(tr.form_edit, { id: movement.id })} onClose={fermer} size="lg">
      {nouveau && enCours.length === 0 ? (
        <p className="text-sm text-fg-2">{tr.no_incident}</p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {nouveau ? (
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-inc`} className={LABEL}>{tr.f_incident}</label>
                <select id={`${uid}-inc`} className={FIELD} value={draft.incidentId} onChange={(e) => edit({ incidentId: e.target.value })} required>
                  <option value="" disabled>—</option>
                  {enCours.map((i) => (
                    <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <p className={LABEL}>{tr.f_incident}</p>
                <p className="text-sm text-fg">
                  <span className="font-mono text-xs text-fg-2">{movement.incidentId}</span>{" "}
                  <span dir="auto">{movement.incidentTitle}</span>
                </p>
              </div>
            )}
            <div>
              <label htmlFor={`${uid}-kind`} className={LABEL}>{tr.f_kind}</label>
              <select id={`${uid}-kind`} className={FIELD} value={draft.kind} onChange={(e) => edit({ kind: e.target.value as MovementDraft["kind"] })}>
                {TRANSPORT_KINDS.map((k) => (
                  <option key={k} value={k}>{tr.kinds[k]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-label`} className={LABEL}>{tr.f_label}</label>
              <input
                id={`${uid}-label`}
                dir="auto"
                className={FIELD}
                value={draft.label}
                maxLength={TRANSPORT_LIMITS.label}
                placeholder={tr.f_label_ph}
                autoComplete="off"
                required
                onChange={(e) => edit({ label: e.target.value })}
              />
            </div>
          </div>

          <datalist id={`${uid}-places`}>
            {places.map((p) => (
              <option key={p.label} value={p.label} />
            ))}
          </datalist>
          <PlaceFields uid={`${uid}-from`} legend={tr.f_origin} list={`${uid}-places`} value={draft.origin} places={places} tr={tr} onChange={(origin) => edit({ origin })} />
          <PlaceFields uid={`${uid}-to`} legend={tr.f_destination} list={`${uid}-places`} value={draft.destination} places={places} tr={tr} onChange={(destination) => edit({ destination })} />
          <p className={`${HINT} -mt-2`}>{tr.f_place_hint}</p>

          <fieldset className="min-w-0">
            <legend className={LABEL}>{tr.f_duration}</legend>
            <div className="grid grid-cols-2 gap-3 sm:max-w-xs">
              <div>
                <label htmlFor={`${uid}-h`} className="mb-1 block text-xs text-fg-3">{tr.f_hours}</label>
                <input id={`${uid}-h`} dir="ltr" inputMode="numeric" className={`${FIELD} tabular-nums`} value={draft.hours} disabled={enRoute} autoComplete="off" onChange={(e) => edit({ hours: e.target.value })} />
              </div>
              <div>
                <label htmlFor={`${uid}-m`} className="mb-1 block text-xs text-fg-3">{tr.f_minutes}</label>
                <input id={`${uid}-m`} dir="ltr" inputMode="numeric" className={`${FIELD} tabular-nums`} value={draft.minutes} disabled={enRoute} autoComplete="off" onChange={(e) => edit({ minutes: e.target.value })} />
              </div>
            </div>
            {enRoute && <p className={HINT}>{tr.f_duration_locked}</p>}
          </fieldset>

          <fieldset className="min-w-0">
            <legend className={LABEL}>{tr.f_vehicles}</legend>
            {fleet.length === 0 ? (
              <p className="text-xs text-fg-3">{tr.f_vehicles_none}</p>
            ) : (
              <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-line">
                {fleet.map((v) => (
                  <VehicleOption key={v.id} v={v} checked={draft.vehicleIds.includes(v.id)} onChange={(on) => toggleVehicle(v.id, on)} />
                ))}
              </ul>
            )}
            <p className={HINT}>{tr.f_vehicles_hint}</p>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-means`} className={LABEL}>{tr.f_means}</label>
              <input id={`${uid}-means`} dir="auto" className={FIELD} value={draft.means} maxLength={TRANSPORT_LIMITS.means} placeholder={tr.f_means_ph} autoComplete="off" onChange={(e) => edit({ means: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${uid}-cargo`} className={LABEL}>{tr.f_cargo}</label>
              <input id={`${uid}-cargo`} dir="auto" className={FIELD} value={draft.cargo} maxLength={TRANSPORT_LIMITS.cargo} placeholder={tr.f_cargo_ph} autoComplete="off" onChange={(e) => edit({ cargo: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-note`} className={LABEL}>{tr.f_note}</label>
              <textarea id={`${uid}-note`} dir="auto" className={FIELD} rows={2} value={draft.note} maxLength={TRANSPORT_LIMITS.note} onChange={(e) => edit({ note: e.target.value })} />
            </div>
          </div>

          {nouveau && (
            <label className="flex items-center gap-2 text-sm text-fg max-lg:min-h-[44px]">
              <input type="checkbox" className="h-4 w-4 accent-accent-fill" checked={departNow} onChange={(e) => setDepartNow(e.target.checked)} />
              {tr.f_depart_now}
            </label>
          )}

          {indice && <p className="text-xs text-fg-3">{indice}</p>}
          {erreur && <FieldError>{erreur}</FieldError>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
              {t.cancel}
            </button>
            <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={problem !== null || unchanged || busy} aria-busy={busy}>
              {nouveau ? tr.submit_new : tr.submit_edit}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const EMPTY_FLEET: FleetVehicle[] = [];

const PROBLEM_TEXT: Record<NonNullable<ReturnType<typeof movementProblem>>, (tr: TransportDict) => string> = {
  required: (tr) => tr.p_required,
  position: (tr) => tr.p_position,
  duration: (tr) => tr.p_duration,
  too_long: (tr) => tr.p_too_long,
};

/** Un lieu : son nom (un lieu connu remplit sa position) et sa position. */
function PlaceFields({
  uid,
  legend,
  list,
  value,
  places,
  tr,
  onChange,
}: {
  uid: string;
  legend: string;
  list: string;
  value: PlaceDraft;
  places: readonly KnownPlace[];
  tr: TransportDict;
  onChange: (p: PlaceDraft) => void;
}) {
  const setLabel = (label: string) => {
    const known = matchPlace(places, label);
    onChange(known ? { label, lat: String(known.ll[1]), lon: String(known.ll[0]) } : { ...value, label });
  };
  return (
    <fieldset className="min-w-0">
      <legend className={LABEL}>{legend}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor={`${uid}-name`} className="mb-1 block text-xs text-fg-3">{tr.f_place}</label>
          <input id={`${uid}-name`} dir="auto" list={list} className={FIELD} value={value.label} maxLength={TRANSPORT_LIMITS.place} placeholder={tr.f_place_ph} autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`${uid}-lat`} className="mb-1 block text-xs text-fg-3">{tr.f_lat}</label>
          <input id={`${uid}-lat`} dir="ltr" inputMode="decimal" className={`${FIELD} tabular-nums`} value={value.lat} autoComplete="off" onChange={(e) => onChange({ ...value, lat: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${uid}-lon`} className="mb-1 block text-xs text-fg-3">{tr.f_lon}</label>
          <input id={`${uid}-lon`} dir="ltr" inputMode="decimal" className={`${FIELD} tabular-nums`} value={value.lon} autoComplete="off" onChange={(e) => onChange({ ...value, lon: e.target.value })} />
        </div>
      </div>
    </fieldset>
  );
}

/** Un véhicule du parc, à cocher : plaque, modèle, unité. */
function VehicleOption({ v, checked, onChange }: { v: FleetVehicle; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2 max-lg:min-h-[44px]">
        <input type="checkbox" className="h-4 w-4 shrink-0 accent-accent-fill" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="font-mono text-xs text-fg" dir="ltr">{v.plate}</span>
        <span dir="auto" className="min-w-0 flex-1 truncate text-fg-2">{v.model}</span>
        <span dir="auto" className="min-w-0 max-w-[40%] truncate text-xs text-fg-3">{v.unitName}</span>
      </label>
    </li>
  );
}
