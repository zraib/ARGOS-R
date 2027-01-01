"use client";

// ============================================================================
// IRIS — inscrire ou modifier un convoi
//
// Il sert une opération, ou répond à une demande précise (ADR 0094) : il arrive
// alors déjà rempli. On dit d'où il part et où il va (un lieu connu remplit sa
// position), ce qu'il porte et avec quels véhicules. Parti d'un dépôt, il y
// prend son chargement ligne par ligne. La durée du trajet est estimée tant que
// personne n'en sait plus. Parti, elle ne change plus : l'arrivée se corrige par
// un point de situation.
// ============================================================================

import { useEffect, useId, useMemo, useState } from "react";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { obstaclesOf, type TracingView } from "@/lib/tracings";
import { useArgos, useModules } from "@/lib/store";
import { answersLabel, estimatedTrip } from "@/lib/answers";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { StockEntry } from "@/lib/registres";
import { assignableSides, sideOfUnit } from "@/lib/sides";
import type { Unit } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { Pill } from "@/components/ui/Pill";
import { SwitchRow } from "@/components/map/parts/Switch";
import { AreaField, COMPOSE_LABEL, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, FieldNote, SelectField, Stepper, TextField } from "@/components/console";
import {
  TRANSPORT_KINDS,
  TRANSPORT_LIMITS,
  carries,
  fleetFor,
  isOpen,
  knownPlaces,
  matchPlace,
  movementChanges,
  movementDraftOf,
  movementProblem,
  needConvoyBody,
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

interface FormProps {
  /** Le convoi à modifier ; absent pour en inscrire un. */
  movement: TransportMovement | null;
  /** L'opération choisie sur le bureau, proposée d'abord. */
  defaultIncident: string;
  /** La demande à laquelle il répond. */
  need?: DispatchNeed | null;
  /** Ce que l'écran d'où l'on vient sait déjà : le dépôt, l'hôpital, le lieu du besoin. */
  start?: MovementDraft;
  onClose: () => void;
  onSaved: (id: string) => void;
}

export function MovementFormModal({ open, ...props }: { open: boolean } & FormProps) {
  // Une saisie neuve à chaque ouverture : le formulaire est remonté.
  if (!open) return null;
  return <Form {...props} />;
}

function Form({ movement, defaultIncident, need = null, start, onClose, onSaved }: FormProps) {
  const m = useModules();
  const tr = m.conduite.transport;
  const f = m.fenetres;
  const duree = useDuration();
  const { n } = useFormat();
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const hospitals = useArgos((s) => s.hospitals);
  const units = useArgos((s) => s.units);
  const cities = useArgos((s) => s.cities);
  const fleet = useArgos((s) => s.transportBoard?.fleet ?? EMPTY_FLEET);
  const movements = useArgos((s) => s.transportBoard?.movements ?? NO_MOVEMENT);
  const tracings = useArgos((s) => s.tracingsBoard?.tracings ?? NO_TRACING);
  const traceWords = useTracingWords();
  const createTransport = useArgos((s) => s.createTransport);
  const sendNeedConvoy = useArgos((s) => s.sendNeedConvoy);
  const updateTransport = useArgos((s) => s.updateTransport);
  const showToast = useArgos((s) => s.showToast);

  const enCours = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);
  const places = useMemo(
    () => knownPlaces({ incidents: enCours, hospitals, units, cities }),
    [enCours, hospitals, units, cities],
  );
  const firstIncident = enCours.some((i) => i.id === defaultIncident) ? defaultIncident : enCours.length === 1 ? enCours[0].id : "";
  const [raw, setDraft] = useState<MovementDraft>(() => start ?? movementDraftOf(movement ?? undefined, firstIncident));
  // La durée suit le trajet tant qu'on ne l'a pas dite.
  const [timed, setTimed] = useState(movement !== null);
  const [departNow, setDepartNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const edit = (patch: Partial<MovementDraft>) => {
    setErreur(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const nouveau = movement === null;
  const [from, to] = [readPlace(raw.origin), readPlace(raw.destination)];
  const guess = !timed && from && to ? estimatedTrip(from.ll, to.ll) : null;
  const draft: MovementDraft = guess ? { ...raw, hours: guess.hours, minutes: guess.minutes } : raw;
  const setTime = (patch: Partial<MovementDraft>) => {
    setTimed(true);
    edit({ hours: draft.hours, minutes: draft.minutes, ...patch });
  };
  const depot = nouveau ? units.find((u) => u.nom === clean(draft.origin.label)) : undefined;
  const shelf = useDepotShelf(depot);
  // Ce que la demande nomme d'abord.
  const orderedShelf = need ? [...shelf].sort((a, b) => Number(answersLabel(b, need.label)) - Number(answersLabel(a, need.label))) : shelf;
  const enRoute = movement?.status === "en_route";
  const problem = movementProblem(draft);
  // Un convoi qui répond à une demande dit ce qu'il apporte ; une évacuation emmène, elle n'apporte rien.
  const mustCarry = !!need && need.kind !== "evac";
  const changes = movement ? movementChanges(draft, movement) : null;
  const unchanged = changes !== null && Object.keys(changes).length === 0;

  const enregistrer = async () => {
    if (problem || busy || unchanged || (mustCarry && !carries(draft))) return;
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
    if (need) {
      const r = await sendNeedConvoy(need.id, needConvoyBody(draft, departNow));
      setBusy(false);
      if (!r.ok) return setErreur(transportFailureText(r, tr));
      showToast(tpl(tr.created, { id: clean(draft.label) }));
      onSaved(need.id);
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
  const loaded = draft.vehicleIds.length > 0 || !!draft.means.trim() || carries(draft);
  const taken = shelf.filter((l) => (draft.stock[l.id] ?? 0) > 0);
  // Les véhicules déjà sur la route, ou en panne, ne partent pas.
  const onRoad = new Set(movements.filter((x) => isOpen(x) && x.id !== movement?.id).flatMap((x) => x.vehicleIds));
  const offered = fleetFor(fleet.filter((v) => draft.vehicleIds.includes(v.id) || (!onRoad.has(v.id) && v.status !== "maintenance" && v.status !== "out_of_service")), draft.kind, depot?.id);
  const named = fleet.filter((v) => draft.vehicleIds.includes(v.id)).map((v) => v.plate);
  const sheet = (
    <ComposerSummary
      code={movement?.id}
      title={draft.label.trim() || tr.f_label}
      marks={<Pill tone="gray" size="sm" label={tr.kinds[draft.kind]} />}
      facts={[
        need ? { label: tr.answers, value: <span dir="ltr">{need.id}</span> } : { label: tr.f_incident, value: <span dir="ltr">{draft.incidentId || "—"}</span> },
        { label: tr.f_origin, value: <span dir="auto">{draft.origin.label.trim() || "—"}</span> },
        { label: tr.f_destination, value: <span dir="auto">{draft.destination.label.trim() || "—"}</span> },
        ...(followed ? [{ label: tr.f_route, value: <span dir="auto">{followed.name}</span> }] : []),
        { label: tr.f_duration, value: lasting ? duree(minutes) : "—" },
        ...(loaded ? [{ label: tr.col_means, value: <span dir="auto">{[...named, draft.means.trim()].filter(Boolean).join(" · ") || "—"}</span> }] : []),
        ...taken.map((l) => ({ label: l.desig, value: n(draft.stock[l.id] ?? 0) })),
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
      blocked={problem !== null || unchanged || (mustCarry && !carries(draft))}
      checks={[
        ...(nouveau ? [{ key: "incident", label: f.ck.incident, ok: draft.incidentId !== "" }] : []),
        { key: "label", label: f.ck.label, ok: !!draft.label.trim() },
        { key: "route", label: f.ck.route, ok: placed(draft.origin) && placed(draft.destination) },
        { key: "duration", label: tr.p_duration, ok: lasting },
        ...(mustCarry ? [{ key: "load", label: tr.check_load, ok: carries(draft) }] : []),
        ...(nouveau ? [] : [{ key: "changed", label: f.ck.changed, ok: !unchanged }]),
      ]}
      preview={sheet}
    >
      <ComposerStep index={1} title={f.step.movement} done={draft.incidentId !== "" && !!draft.label.trim()}>
        {need ? (
          <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5">
            <p className="text-[11px] text-fg-3">{tr.answers} <span className="font-mono">{need.id}</span></p>
            <p dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{need.label}</p>
          </div>
        ) : nouveau ? (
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
        <PlaceFields legend={tr.f_origin} list={`${uid}-places`} value={draft.origin} places={places} tr={tr} onChange={(origin) => edit({ origin, ...(clean(origin.label) === clean(draft.origin.label) ? {} : { stock: {} }) })} />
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
      <ComposerStep index={3} title={tr.f_duration} hint={enRoute ? tr.f_duration_locked : guess ? tpl(tr.f_duration_auto, { km: n(Math.round(guess.km * ROAD)) }) : undefined} done={lasting}>
        {!enRoute && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
            <Stepper label={tr.f_hours} value={Number(draft.hours) || 0} max={168} onChange={(v) => setTime({ hours: String(v) })} />
            <Stepper label={tr.f_minutes} value={Number(draft.minutes) || 0} max={59} step={5} onChange={(v) => setTime({ minutes: String(v) })} />
          </div>
        )}
        {nouveau && <SwitchRow on={departNow} onToggle={() => setDepartNow((v) => !v)} label={tr.f_depart_now} />}
      </ComposerStep>
      <ComposerStep index={4} title={f.step.load} optional={mustCarry ? undefined : m.console.compose.optional} done={mustCarry ? carries(draft) : loaded}>
        {shelf.length > 0 && depot && (
          <fieldset className="min-w-0">
            <legend className={COMPOSE_LABEL}>{tr.f_stock} · <bdi>{depot.nom}</bdi></legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {orderedShelf.map((l) => (
                <div key={l.id} className="min-w-0">
                  <Stepper label={l.desig} value={draft.stock[l.id] ?? 0} max={l.stock} step={l.stock >= 200 ? 10 : 1} onChange={(v) => edit({ stock: { ...draft.stock, [l.id]: v } })} />
                  <FieldNote>{tpl(tr.f_stock_left, { n: n(l.stock) })}</FieldNote>
                </div>
              ))}
            </div>
            <FieldNote>{tr.f_stock_hint}</FieldNote>
          </fieldset>
        )}
        {movement?.loads && movement.loads.length > 0 && (
          <div>
            <p className={COMPOSE_LABEL}>{tr.loads}</p>
            <p className="text-[13px] text-fg">{movement.loads.map((l) => tpl(tr.load_line, { label: l.label, n: n(l.qty) })).join(" · ")}</p>
            <FieldNote>{tr.f_stock_locked}</FieldNote>
          </div>
        )}
        <fieldset className="min-w-0">
          <legend className={COMPOSE_LABEL}>{tr.f_vehicles}</legend>
          {offered.length === 0 ? (
            <FieldNote>{tr.f_vehicles_none}</FieldNote>
          ) : (
            <>
              <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-line">
                {offered.map((v) => (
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

/** La route fait des détours : de la distance à vol d'oiseau à celle qu'on roule (`etaMinutes`). */
const ROAD = 1.3;
const EMPTY_FLEET: FleetVehicle[] = [];
const NO_TRACING: TracingView[] = [];
const NO_MOVEMENT: TransportMovement[] = [];
const NO_STOCK: StockEntry[] = [];
const clean = (v: string) => v.trim().replace(/\s+/g, " ");

/** Ce qu'on peut prendre au dépôt d'où il part ; rien si ce compte n'ouvre pas ce dépôt. */
function useDepotShelf(depot: Unit | undefined): StockEntry[] {
  const role = useArgos((s) => s.role);
  const stock = useArgos((s) => s.meansDir?.stock ?? NO_STOCK);
  const loadMeans = useArgos((s) => s.loadMeans);
  const permissions = useArgos((s) => s.permissions);
  const holds = useCan("assignments:create");
  useEffect(() => {
    if (permissions !== null) void loadMeans();
  }, [permissions, loadMeans]);
  return useMemo(
    () => (depot && holds && assignableSides(role).includes(sideOfUnit(depot)) ? stock.filter((s) => s.unitId === depot.id && s.cond === "ok" && s.stock > 0) : NO_STOCK),
    [depot, holds, role, stock],
  );
}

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
