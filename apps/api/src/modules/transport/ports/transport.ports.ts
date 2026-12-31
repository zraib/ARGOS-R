// ============================================================================
// IRIS — ports des mouvements de transport : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { TrackerFix, TransportState } from "@/modules/transport/domain/movement";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface TransportStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): TransportState;
  save(state: TransportState): void;
}
export const TRANSPORT_STORE = Symbol("TRANSPORT_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface TransportDirectory {
  nameOf(username: string): string;
}
export const TRANSPORT_DIRECTORY = Symbol("TRANSPORT_DIRECTORY");

/** Les incidents de la station : un mouvement n'appartient qu'à un incident qui existe. */
export interface TransportIncidents {
  /** Le titre de l'incident, ou `undefined` s'il n'existe pas. */
  titleOf(incidentId: string): string | undefined;
}
export const TRANSPORT_INCIDENTS = Symbol("TRANSPORT_INCIDENTS");

/** Les entités qui tiennent un parc. */
export type FleetHolderKind = "unit" | "hospital" | "field_hospital" | "shelter" | "morgue";

/** Un véhicule nommé du parc des unités. */
export interface FleetVehicle {
  id: string;
  plate: string;
  kind: string;
  model: string;
  status: string;
  /** La sorte d'entité qui le tient (unité, hôpital, abri, morgue) ; `unitId` est son identifiant. */
  holderKind: FleetHolderKind;
  unitId: string;
  unitName: string;
}

/** Le parc de véhicules des unités (liste nominative, ADR 0026). */
export interface TransportFleet {
  find(vehicleId: string): FleetVehicle | undefined;
  /** Tous les véhicules de la station, par unité puis par immatriculation. */
  list(): FleetVehicle[];
}
export const TRANSPORT_FLEET = Symbol("TRANSPORT_FLEET");

/** Les traceurs GPS posés sur des véhicules (ADR 0008). */
export interface TransportTrackers {
  /** La position la plus récente relevée par un traceur en service posé sur l'un de ces véhicules, ou `null`. */
  lastFix(vehicleIds: readonly string[]): Promise<TrackerFix | null>;
}
export const TRANSPORT_TRACKERS = Symbol("TRANSPORT_TRACKERS");

/** Prévient les postes ouverts que les mouvements ont changé. */
export interface TransportEvents {
  changed(): void;
}
export const TRANSPORT_EVENTS = Symbol("TRANSPORT_EVENTS");

/** L'heure du serveur. */
export interface TransportClock {
  now(): Date;
}
export const TRANSPORT_CLOCK = Symbol("TRANSPORT_CLOCK");
