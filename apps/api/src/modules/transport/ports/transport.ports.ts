// ============================================================================
// IRIS — ports des mouvements de transport : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { TrackerFix, TransportRecord, TransportState } from "@/modules/transport/domain/movement";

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

/** Un itinéraire tracé sur la carte de l'opération (ADR 0057), tel qu'un convoi le suit. */
export interface TracedRoad {
  id: string;
  name: string;
  state: "planned" | "active" | "lifted";
}

/** Un barrage fermé ou une zone interdite sur la route d'un convoi. */
export interface RoadBar {
  id: string;
  name: string;
  kind: "perimeter" | "roadblock";
  /** Prévu, il barrera la route ; en place, il la barre. */
  state: "planned" | "active";
}

/** Les itinéraires tracés, et ce qui les barre. */
export interface TransportRoads {
  /** L'itinéraire, s'il est tracé pour cette opération. */
  find(incidentId: string, routeId: string): TracedRoad | undefined;
  /** Le morceau de cet itinéraire entre deux lieux, dans le sens du trajet ; vide s'il n'en reste rien. */
  between(routeId: string, from: [number, number], to: [number, number]): [number, number][];
  /** Ce qui barre cette route aux convois de l'opération, en place d'abord. */
  barring(incidentId: string, road: readonly [number, number][]): RoadBar[];
}
export const TRANSPORT_ROADS = Symbol("TRANSPORT_ROADS");

/** Un tracé a changé sur la carte d'une opération. */
export interface RoadChange {
  incidentId: string;
  by: { username: string; name: string };
  /** L'itinéraire qui vient d'être fermé. */
  closed?: TracedRoad;
  /** Le barrage ou la zone, et les routes qu'il vient de couper : celles qu'il laissait libres avant ce geste. */
  bar?: RoadBar;
  cuts?(road: readonly [number, number][]): boolean;
}

/** La route d'un convoi se ferme devant lui. */
export interface RoadWarning {
  movement: TransportRecord;
  /** Les entités dont il emploie les véhicules. */
  holders: { kind: FleetHolderKind; id: string }[];
  road: TracedRoad;
  /** Ce qui la barre ; absent quand l'itinéraire lui-même est fermé. */
  bar?: RoadBar;
  by: { username: string; name: string };
}

/** Du matériel à prendre dans les parcs pour un convoi. */
export interface LoadRequest {
  incidentId: string;
  /** Ce que le convoi en fait, tel que le parc le garde. */
  mission: string;
  /** Les articles (`EQ-n`) et leur quantité. */
  items: unknown;
}

/** Les parcs des unités : ce qu'un convoi y a pris rentre s'il est annulé. */
export interface TransportStock {
  giveBack(engagementIds: readonly string[], note: string, by: string): void;
}
export const TRANSPORT_STOCK = Symbol("TRANSPORT_STOCK");

/** Ce qui vient d'arriver à un convoi, pour le module qui l'attend (la file des demandes). */
export interface MovementNews {
  movement: TransportRecord;
  step: "departed" | "reported" | "changed" | "arrived" | "cancelled";
  by: string;
  /** Le motif d'une annulation. */
  note?: string;
}
export type MovementObserver = (news: MovementNews) => void;

export interface TransportEvents {
  /** Les postes ouverts relisent les mouvements. */
  changed(): void;
  /** Ceux qui conduisent ce convoi l'apprennent. */
  roadClosed(warning: RoadWarning): void;
}
export const TRANSPORT_EVENTS = Symbol("TRANSPORT_EVENTS");

/** L'heure du serveur. */
export interface TransportClock {
  now(): Date;
}
export const TRANSPORT_CLOCK = Symbol("TRANSPORT_CLOCK");
