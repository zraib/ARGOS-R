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
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { obstaclesOf, type TracingView } from "@/lib/tracings";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Pill } from "@/components/ui/Pill";
import { SwitchRow } from "@/components/map/parts/Switch";
import { AreaField, COMPOSE_LABEL, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, FieldNote, SelectField, Stepper, TextField } from "@/components/console";
import {
  TRANSPORT_KINDS,
  TRANSPORT_LIMITS,
  knownPlaces,
  matchPlace,
  movementChanges,
  movementDraftOf,
  movementProblem,
  newMovementBody,
  readDuration,
  readPlace,
  type FleetVehicle,
  type KnownPlace,
  type MovementDraft,
  type PlaceDraft,
  type TransportMovement,
} from "@/lib/transport";
import { transportFailureText, useDuration, type TransportDict } from "./MovementParts";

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
  const m = useModules();
  const tr = m.conduite.transport;
  const f = m.fenetres;
  const duree = useDuration();
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const cities = useArgos((s) => s.cities);
  const fleet = useArgos((s) => s.transportBoard?.fleet ?? EMPTY_FLEET);
  const tracings = useArgos((s) => s.tracingsBoard?.tracings ?? NO_TRACING);
  const traceWords = useTracingWords();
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

  const enregistrer = async () => {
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

  // Les itinéraires ouverts ou prévus de l'opération ; celui qu'il suit déjà reste au choix, même fermé depuis.
  const routes = tracings.filter((t) => t.kind === "route" && t.incidentId === draft.incidentId && (t.state !== "lifted" || t.id === movement?.route?.id));
  const followed = routes.find((t) => t.id === draft.routeId);
  const cut = followed && followed.state !== "lifted" ? obstaclesOf({ ...followed, rule: "rescue" }, tracings.filter((t) => t.incidentId === draft.incidentId)) : [];

  const placed = (p: PlaceDraft) => !!p.label.trim() && readPlace(p) !== null;
  const minutes = readDuration(draft.hours, draft.minutes);
  const lasting = minutes !== null && minutes >= 1 && minutes <= TRANSPORT_LIMITS.maxMinutes;
  const loaded = draft.vehicleIds.length > 0 || !!draft.means.trim() || !!draft.cargo.trim();
  const named = fleet.filter((v) => draft.vehicleIds.includes(v.id)).map((v) => v.plate);
  const sheet = (
    <ComposerSummary
      code={movement?.id}
      title={draft.label.trim() || tr.f_label}
      marks={<Pill tone="gray" size="sm" label={tr.kinds[draft.kind]} />}
      facts={[
        { label: tr.f_incident, value: <span dir="ltr">{draft.incidentId || "—"}</span> },
        { label: tr.f_origin, value: <span dir="auto">{draft.origin.label.trim() || "—"}</span> },
        { label: tr.f_destination, value: <span dir="auto">{draft.destination.label.trim() || "—"}</span> },
        ...(followed ? [{ label: tr.f_route, value: <span dir="auto">{followed.name}</span> }] : []),
        { label: tr.f_duration, value: lasting ? duree(minutes) : "—" },
        ...(loaded ? [{ label: tr.col_means, value: <span dir="auto">{[...named, draft.means.trim()].filter(Boolean).join(" · ") || "—"}</span> }] : []),
        ...(draft.cargo.trim() ? [{ label: tr.f_cargo, value: <span dir="auto">{draft.cargo.trim()}</span> }] : []),
      ]}
    />
  );

  return (
    <ComposerModal
      title={nouveau ? tr.form_new : tpl(tr.form_edit, { id: movement.id })}
      eyebrow={f.eb.transport}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void enregistrer()}
      submitLabel={nouveau ? tr.submit_new : tr.submit_edit}
      busy={busy}
      error={erreur ?? (problem === "too_long" ? tr.p_too_long : null)}
      blocked={problem !== null || unchanged}
      checks={[
        ...(nouveau ? [{ key: "incident", label: f.ck.incident, ok: draft.incidentId !== "" }] : []),
        { key: "label", label: f.ck.label, ok: !!draft.label.trim() },
        { key: "route", label: f.ck.route, ok: placed(draft.origin) && placed(draft.destination) },
        { key: "duration", label: tr.p_duration, ok: lasting },
        ...(nouveau ? [] : [{ key: "changed", label: f.ck.changed, ok: !unchanged }]),
      ]}
      preview={sheet}
    >
      <ComposerStep index={1} title={f.step.movement} done={draft.incidentId !== "" && !!draft.label.trim()}>
        {nouveau ? (
          enCours.length === 0 ? (
            <p className="rounded-lg border border-line p-3 text-sm text-fg-2">{tr.no_incident}</p>
          ) : (
            <SelectField label={tr.f_incident} value={draft.incidentId} onChange={(incidentId) => edit({ incidentId, routeId: "" })} options={enCours.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
          )
        ) : (
          <p className="text-[13px] text-fg-2">
            <span className="font-mono text-xs">{movement.incidentId}</span> <span dir="auto">{movement.incidentTitle}</span>
          </p>
        )}
        <ChoiceTiles compact columns="grid-cols-2 sm:grid-cols-3" label={tr.f_kind} tiles={TRANSPORT_KINDS.map((k) => ({ value: k, title: tr.kinds[k] }))} value={draft.kind} onChange={(kind) => edit({ kind })} />
        <TextField label={tr.f_label} value={draft.label} maxLength={TRANSPORT_LIMITS.label} placeholder={tr.f_label_ph} onChange={(label) => edit({ label })} />
      </ComposerStep>
      <ComposerStep index={2} title={f.step.route} hint={tr.f_place_hint} done={placed(draft.origin) && placed(draft.destination)}>
        <datalist id={`${uid}-places`}>
          {places.map((p) => (
            <option key={p.label} value={p.label} />
          ))}
        </datalist>
        <PlaceFields legend={tr.f_origin} list={`${uid}-places`} value={draft.origin} places={places} tr={tr} onChange={(origin) => edit({ origin })} />
        <PlaceFields legend={tr.f_destination} list={`${uid}-places`} value={draft.destination} places={places} tr={tr} onChange={(destination) => edit({ destination })} />
        {routes.length === 0 ? (
          draft.incidentId !== "" && <FieldNote>{tr.f_route_empty}</FieldNote>
        ) : (
          <div>
            <SelectField
              label={tr.f_route}
              value={draft.routeId}
              onChange={(routeId) => edit({ routeId })}
              options={[
                { value: "", label: tr.f_route_none },
                ...routes.map((t) => ({ value: t.id, label: t.state === "planned" ? tpl(tr.f_route_planned, { name: t.name }) : t.name })),
              ]}
            />
            <FieldNote>{tr.f_route_hint}</FieldNote>
            {cut.length > 0 && <FieldNote error>{tpl(m.traces.compose.crosses, { names: traceWords.names(cut) })}</FieldNote>}
          </div>
        )}
      </ComposerStep>
      <ComposerStep index={3} title={tr.f_duration} hint={enRoute ? tr.f_duration_locked : undefined} done={lasting}>
        {!enRoute && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
            <Stepper label={tr.f_hours} value={Number(draft.hours) || 0} max={168} onChange={(v) => edit({ hours: String(v) })} />
            <Stepper label={tr.f_minutes} value={Number(draft.minutes) || 0} max={59} step={5} onChange={(v) => edit({ minutes: String(v) })} />
          </div>
        )}
        {nouveau && <SwitchRow on={departNow} onToggle={() => setDepartNow((v) => !v)} label={tr.f_depart_now} />}
      </ComposerStep>
      <ComposerStep index={4} title={f.step.load} optional={m.console.compose.optional} done={loaded}>
        <fieldset className="min-w-0">
          <legend className={COMPOSE_LABEL}>{tr.f_vehicles}</legend>
          {fleet.length === 0 ? (
            <FieldNote>{tr.f_vehicles_none}</FieldNote>
          ) : (
            <>
              <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-line">
                {fleet.map((v) => (
                  <VehicleOption key={v.id} v={v} checked={draft.vehicleIds.includes(v.id)} onChange={(on) => toggleVehicle(v.id, on)} />
                ))}
              </ul>
              <FieldNote>{tr.f_vehicles_hint}</FieldNote>
            </>
          )}
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label={tr.f_means} value={draft.means} maxLength={TRANSPORT_LIMITS.means} placeholder={tr.f_means_ph} onChange={(means) => edit({ means })} />
          <TextField label={tr.f_cargo} value={draft.cargo} maxLength={TRANSPORT_LIMITS.cargo} placeholder={tr.f_cargo_ph} onChange={(cargo) => edit({ cargo })} />
        </div>
      </ComposerStep>
      <ComposerStep index={5} last title={tr.f_note} optional={m.console.compose.optional} done={!!draft.note.trim()}>
        <AreaField hideLabel label={tr.f_note} value={draft.note} rows={2} maxLength={TRANSPORT_LIMITS.note} onChange={(note) => edit({ note })} />
      </ComposerStep>
    </ComposerModal>
  );
}

const EMPTY_FLEET: FleetVehicle[] = [];
const NO_TRACING: TracingView[] = [];

/** Un lieu : son nom (un lieu connu remplit sa position) et sa position. */
function PlaceFields({ legend, list, value, places, tr, onChange }: { legend: string; list: string; value: PlaceDraft; places: readonly KnownPlace[]; tr: TransportDict; onChange: (p: PlaceDraft) => void }) {
  const setLabel = (label: string) => {
    const known = matchPlace(places, label);
    onChange(known ? { label, lat: String(known.ll[1]), lon: String(known.ll[0]) } : { ...value, label });
  };
  const unread = !!(value.lat.trim() && value.lon.trim()) && readPlace(value) === null;
  return (
    <div role="group" aria-label={legend} className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <TextField className="col-span-2 sm:col-span-1" label={legend} list={list} value={value.label} maxLength={TRANSPORT_LIMITS.place} placeholder={tr.f_place_ph} onChange={setLabel} />
      <TextField code inputMode="decimal" label={tr.f_lat} value={value.lat} onChange={(lat) => onChange({ ...value, lat })} />
      <TextField code inputMode="decimal" label={tr.f_lon} value={value.lon} onChange={(lon) => onChange({ ...value, lon })} />
      {unread && <div className="col-span-full -mt-2"><FieldNote error>{tr.p_position}</FieldNote></div>}
    </div>
  );
}

/** Un véhicule du parc, à cocher : plaque, modèle, unité. */
function VehicleOption({ v, checked, onChange }: { v: FleetVehicle; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2 max-lg:min-h-[44px]">
        <input type="checkbox" className="h-4 w-4 shrink-0 accent-[rgb(var(--sec))]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="font-mono text-xs text-fg" dir="ltr">{v.plate}</span>
        <span dir="auto" className="min-w-0 flex-1 truncate text-fg-2">{v.model}</span>
        <span dir="auto" className="min-w-0 max-w-[40%] truncate text-xs text-fg-3">{v.unitName}</span>
      </label>
    </li>
  );
}
