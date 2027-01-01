// ============================================================================
// IRIS — mouvements de transport : types du contrat et lectures pures
//
// Les mouvements viennent de `/transport/movements` (ADR 0028) avec, pour
// chacun, ce que le serveur calcule à la lecture : avancement, temps restant,
// retard, position du moment et d'où elle vient. Ce fichier ne fait que
// vérifier une saisie avant l'envoi, préparer ce qui part et ranger ce qui
// arrive : les règles qui comptent sont celles du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { ConvoyForNeedBody, NewTransportBody, TransportChangeBody, TransportReportBody } from "@/lib/api-client";

type Schemas = components["schemas"];
export type TransportBoardView = Schemas["TransportBoardView"];
export type TransportMovement = Schemas["TransportMovement"];
export type TransportEvent = Schemas["TransportEvent"];
export type FleetVehicle = Schemas["FleetVehicle"];
export type TransportKind = TransportMovement["kind"];
export type TransportStatus = TransportMovement["status"];

/** Dans l'ordre où l'écran les propose. */
export const TRANSPORT_KINDS: readonly TransportKind[] = ["logistics", "rescue", "medevac", "supply", "other"];

/** Bornes du serveur (`TRANSPORT_LIMITS`). */
export const TRANSPORT_LIMITS = { label: 120, place: 80, means: 120, cargo: 160, note: 300, vehicles: 50, maxMinutes: 10_080 } as const;

/** Un mouvement prévu ou en route peut encore changer ; arrivé ou annulé, il est clos. */
export const isOpen = (m: Pick<TransportMovement, "status">) => m.status === "planned" || m.status === "en_route";

const clean = (v: string) => v.trim().replace(/\s+/g, " ");

/** Un nombre entier saisi (« 45 »), ou `null`. */
export function readWhole(v: string): number | null {
  const t = v.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

/** Une coordonnée saisie, virgule ou point décimal (« 31,22 »), ou `null`. */
export function readCoord(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Une durée saisie en heures et minutes, en minutes ; `null` si illisible. */
export function readDuration(hours: string, minutes: string): number | null {
  const h = hours.trim() === "" ? 0 : readWhole(hours);
  const m = minutes.trim() === "" ? 0 : readWhole(minutes);
  if (h === null || m === null) return null;
  return h * 60 + m;
}

/** Une durée en heures et minutes, pour l'écran. */
export function splitMinutes(total: number): { h: number; m: number } {
  const t = Math.max(0, Math.round(total));
  return { h: Math.floor(t / 60), m: t % 60 };
}

// --- lieux --------------------------------------------------------------------

/** Un lieu connu de la station, proposé à la saisie. */
export interface KnownPlace {
  label: string;
  ll: [number, number];
}

/**
 * Les lieux proposés : les points des incidents, les établissements de santé,
 * les unités, puis les villes. Un même nom n'est proposé qu'une fois (le
 * premier venu, dans cet ordre).
 */
export function knownPlaces(sources: {
  incidents?: readonly { titre: string; ll: [number, number] }[];
  hospitals?: readonly { nom: string; ll: [number, number] }[];
  units?: readonly { nom: string; ll: [number, number] }[];
  cities?: readonly { v: string; ll: [number, number] }[];
}): KnownPlace[] {
  const seen = new Set<string>();
  const out: KnownPlace[] = [];
  const add = (label: string, ll: [number, number]) => {
    const l = clean(label).slice(0, TRANSPORT_LIMITS.place);
    const key = l.toLocaleLowerCase();
    if (!l || seen.has(key) || !Array.isArray(ll) || ll.length !== 2) return;
    seen.add(key);
    out.push({ label: l, ll: [ll[0], ll[1]] });
  };
  sources.incidents?.forEach((i) => add(i.titre, i.ll));
  sources.hospitals?.forEach((h) => add(h.nom, h.ll));
  sources.units?.forEach((u) => add(u.nom, u.ll));
  sources.cities?.forEach((c) => add(c.v, c.ll));
  return out;
}

/** Le lieu connu qui porte exactement ce nom (sans casse), ou `undefined`. */
export function matchPlace(places: readonly KnownPlace[], label: string): KnownPlace | undefined {
  const key = clean(label).toLocaleLowerCase();
  return key ? places.find((p) => p.label.toLocaleLowerCase() === key) : undefined;
}

// --- saisie d'un mouvement ------------------------------------------------------

export interface PlaceDraft {
  label: string;
  lat: string;
  lon: string;
}

export interface MovementDraft {
  incidentId: string;
  kind: TransportKind;
  label: string;
  means: string;
  vehicleIds: string[];
  origin: PlaceDraft;
  destination: PlaceDraft;
  /** L'itinéraire tracé qu'il suit ; vide : aucun. */
  routeId: string;
  hours: string;
  minutes: string;
  cargo: string;
  /** Ce qu'on prend au dépôt d'où il part : quantité par article. */
  stock: Record<string, number>;
  note: string;
}

const placeDraft = (p?: { label: string; ll: [number, number] }): PlaceDraft =>
  p ? { label: p.label, lat: String(p.ll[1]), lon: String(p.ll[0]) } : { label: "", lat: "", lon: "" };

/** La saisie de départ : le mouvement, ou un nouveau mouvement pour l'opération proposée. */
export function movementDraftOf(m?: TransportMovement, incidentId = ""): MovementDraft {
  const d = splitMinutes(m?.durationMin ?? 0);
  return {
    incidentId: m?.incidentId ?? incidentId,
    kind: m?.kind ?? "logistics",
    label: m?.label ?? "",
    means: m?.means ?? "",
    vehicleIds: m ? [...m.vehicleIds] : [],
    origin: placeDraft(m?.origin),
    destination: placeDraft(m?.destination),
    // Un itinéraire effacé depuis ne se choisit plus : la saisie repart sans lui.
    routeId: m?.route ? (m.routeId ?? "") : "",
    hours: m ? String(d.h) : "",
    minutes: m ? String(d.m) : "",
    cargo: m?.cargo ?? "",
    stock: {},
    note: m?.note ?? "",
  };
}

export type MovementProblem = "required" | "position" | "duration" | "too_long";

export function readPlace(p: PlaceDraft): { label: string; ll: [number, number] } | null {
  const lat = readCoord(p.lat);
  const lon = readCoord(p.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { label: clean(p.label), ll: [lon, lat] };
}

/** Ce qui empêche l'envoi, ou `null`. */
export function movementProblem(d: MovementDraft): MovementProblem | null {
  if (!d.incidentId || !clean(d.label) || !clean(d.origin.label) || !clean(d.destination.label)) return "required";
  if (!d.origin.lat.trim() || !d.origin.lon.trim() || !d.destination.lat.trim() || !d.destination.lon.trim()) return "required";
  if (!readPlace(d.origin) || !readPlace(d.destination)) return "position";
  const duration = readDuration(d.hours, d.minutes);
  if (duration === null || duration < 1 || duration > TRANSPORT_LIMITS.maxMinutes) return "duration";
  if (
    clean(d.label).length > TRANSPORT_LIMITS.label ||
    clean(d.origin.label).length > TRANSPORT_LIMITS.place ||
    clean(d.destination.label).length > TRANSPORT_LIMITS.place ||
    clean(d.means).length > TRANSPORT_LIMITS.means ||
    clean(d.cargo).length > TRANSPORT_LIMITS.cargo ||
    clean(d.note).length > TRANSPORT_LIMITS.note ||
    d.vehicleIds.length > TRANSPORT_LIMITS.vehicles
  ) {
    return "too_long";
  }
  return null;
}

/** Ce qui part pour inscrire le mouvement (la saisie doit être sans problème). */
export function newMovementBody(d: MovementDraft, depart: boolean): NewTransportBody {
  const stock = Object.entries(d.stock).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ id, qty }));
  return {
    incidentId: d.incidentId,
    kind: d.kind,
    label: clean(d.label),
    means: clean(d.means),
    vehicleIds: d.vehicleIds,
    origin: readPlace(d.origin)!,
    destination: readPlace(d.destination)!,
    ...(d.routeId ? { routeId: d.routeId } : {}),
    durationMin: readDuration(d.hours, d.minutes)!,
    cargo: clean(d.cargo),
    note: clean(d.note),
    ...(stock.length > 0 ? { stock } : {}),
    ...(depart ? { depart: true } : {}),
  };
}

/** Le même, pour un convoi qui répond à une demande : c'est elle qui dit l'opération. */
export function needConvoyBody(d: MovementDraft, depart: boolean): ConvoyForNeedBody {
  const { incidentId: _said, ...body } = newMovementBody(d, depart);
  return body;
}

/** Ce qu'il porte, lu sur la saisie : du matériel pris au dépôt, ou un chargement écrit. */
export const carries = (d: Pick<MovementDraft, "cargo" | "stock">): boolean => !!clean(d.cargo) || Object.values(d.stock).some((q) => q > 0);

/**
 * Le parc, rangé pour ce convoi : les véhicules du dépôt d'où il part d'abord,
 * les ambulances en tête d'une évacuation.
 */
export function fleetFor(fleet: readonly FleetVehicle[], kind: TransportKind, unitId?: string): FleetVehicle[] {
  const fits = (v: FleetVehicle) => Number(kind === "medevac" && v.kind === "ambulance");
  return [...fleet].sort((a, b) => fits(b) - fits(a) || Number(b.unitId === unitId) - Number(a.unitId === unitId));
}

const samePlace = (a: { label: string; ll: [number, number] }, b: { label: string; ll: [number, number] }) =>
  a.label === b.label && a.ll[0] === b.ll[0] && a.ll[1] === b.ll[1];

/**
 * Ce qui part pour modifier le mouvement : seulement ce qui a changé (vide si
 * rien). La durée d'un mouvement parti ne part pas : le serveur la refuse ; on
 * corrige alors l'arrivée par un point de situation.
 */
export function movementChanges(d: MovementDraft, m: TransportMovement): TransportChangeBody {
  const out: TransportChangeBody = {};
  if (d.kind !== m.kind) out.kind = d.kind;
  if (clean(d.label) !== m.label) out.label = clean(d.label);
  if (clean(d.means) !== m.means) out.means = clean(d.means);
  if (d.vehicleIds.join("|") !== m.vehicleIds.join("|")) out.vehicleIds = d.vehicleIds;
  const origin = readPlace(d.origin);
  if (origin && !samePlace(origin, m.origin)) out.origin = origin;
  const destination = readPlace(d.destination);
  if (destination && !samePlace(destination, m.destination)) out.destination = destination;
  if (d.routeId !== (m.route ? (m.routeId ?? "") : "")) out.routeId = d.routeId;
  if (clean(d.cargo) !== m.cargo) out.cargo = clean(d.cargo);
  if (clean(d.note) !== m.note) out.note = clean(d.note);
  const duration = readDuration(d.hours, d.minutes);
  if (m.status === "planned" && duration !== null && duration !== m.durationMin) out.durationMin = duration;
  return out;
}

// --- itinéraire suivi (ADR 0073) ------------------------------------------------

/** Ce que la route d'un convoi a devant elle : barrée, bientôt barrée, fermée, ou rien à dire. */
export function roadTrouble(m: Pick<TransportMovement, "status" | "route" | "bars">): { lifted: boolean; now: string[]; soon: string[] } {
  const bars = isOpen(m) ? m.bars : [];
  return {
    lifted: isOpen(m) && m.route?.state === "lifted",
    now: bars.filter((b) => b.state === "active").map((b) => b.name),
    soon: bars.filter((b) => b.state === "planned").map((b) => b.name),
  };
}

/** Les convois encore à faire qui suivent cet itinéraire, ou que ce barrage arrête. */
export function convoysOn(tracingId: string, movements: readonly TransportMovement[]): TransportMovement[] {
  return movements.filter((m) => isOpen(m) && (m.route?.id === tracingId || m.bars.some((b) => b.id === tracingId)));
}

// --- point de situation ---------------------------------------------------------

export interface ReportDraft {
  lat: string;
  lon: string;
  hours: string;
  minutes: string;
  note: string;
}

/** Le point de départ : la position du moment, le temps restant annoncé. */
export function reportDraftOf(m: TransportMovement): ReportDraft {
  const ll = m.position?.ll ?? m.lastReport?.ll ?? null;
  const r = splitMinutes(m.etaMin);
  return { lat: ll ? String(ll[1]) : "", lon: ll ? String(ll[0]) : "", hours: String(r.h), minutes: String(r.m), note: "" };
}

export type ReportProblem = "empty" | "position" | "duration" | "too_long";

/**
 * Ce qui part pour le point de situation, ou le problème qui l'empêche. Une
 * position laissée à la position du moment, ou un temps restant inchangé,
 * comptent quand même : l'opérateur les confirme.
 */
export function reportBody(d: ReportDraft): { body: TransportReportBody } | { problem: ReportProblem } {
  const body: TransportReportBody = {};
  if (d.lat.trim() || d.lon.trim()) {
    const lat = readCoord(d.lat);
    const lon = readCoord(d.lon);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return { problem: "position" };
    body.ll = [lon, lat];
  }
  if (d.hours.trim() || d.minutes.trim()) {
    const eta = readDuration(d.hours, d.minutes);
    if (eta === null || eta > TRANSPORT_LIMITS.maxMinutes) return { problem: "duration" };
    body.etaMin = eta;
  }
  const note = clean(d.note);
  if (note.length > TRANSPORT_LIMITS.note) return { problem: "too_long" };
  if (note) body.note = note;
  if (body.ll === undefined && body.etaMin === undefined && body.note === undefined) return { problem: "empty" };
  return { body };
}

// --- lecture ---------------------------------------------------------------------

/** Les mouvements à suivre (prévus, en route) et les mouvements clos, dans l'ordre du serveur. */
export function splitMovements(list: readonly TransportMovement[]): { open: TransportMovement[]; closed: TransportMovement[] } {
  return { open: list.filter(isOpen), closed: list.filter((m) => !isOpen(m)) };
}

/** Les mouvements que la carte montre : en route, avec une position. */
export function onTheRoad(list: readonly TransportMovement[]): (TransportMovement & { position: NonNullable<TransportMovement["position"]> })[] {
  return list.filter((m): m is TransportMovement & { position: NonNullable<TransportMovement["position"]> } => m.status === "en_route" && m.position !== null);
}

/**
 * Les véhicules que leur convoi montre déjà, au même point : le convoi prend la
 * position de son véhicule suivi le plus récent, qu'on ne dessine pas deux fois.
 */
export function shownByConvoy(movements: readonly TransportMovement[]): Map<string, readonly [number, number]> {
  return new Map(onTheRoad(movements).filter((m) => m.position.source === "tracker").flatMap((m) => m.vehicles.map((v) => [v.id, m.position.ll] as const)));
}

/** L'identifiant du mouvement apparu dans une réponse, pour le montrer aussitôt. */
export function createdMovementId(before: readonly TransportMovement[], after: readonly TransportMovement[]): string | null {
  const known = new Set(before.map((m) => m.id));
  return after.find((m) => !known.has(m.id))?.id ?? null;
}
