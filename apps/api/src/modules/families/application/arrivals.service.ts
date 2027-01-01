// ============================================================================
// IRIS — cas d'usage : annoncer à un abri ceux qu'un bâtiment inhabitable laisse
// dehors, et suivre leur arrivée (ADR 0092)
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { announce, awaited, awaitedIn, closeArrival, findArrival, pendingFor, receive, sentBy, type Arrival, type ArrivalInput, type ArrivalsState } from "@/modules/families/domain/arrivals";
import { FamilyConflictError, FamilyNotFoundError } from "@/modules/families/domain/households";
import {
  ARRIVALS_STORE,
  FAMILIES_CLOCK,
  FAMILIES_DIRECTORY,
  FAMILIES_EVENTS,
  FAMILY_SHELTERS,
  type ArrivalsStore,
  type FamiliesClock,
  type FamiliesDirectory,
  type FamiliesEvents,
  type FamilyShelters,
} from "@/modules/families/ports/families.ports";

/** Une annonce telle que l'écran la reçoit. */
export interface ArrivalView extends Omit<Arrival, "seeded"> {
  shelterName: string;
  /** Ceux qu'on attend encore. */
  awaited: number;
  /** Ce compte peut dire qu'ils ne viennent plus. */
  mayClose: boolean;
}

export interface ArrivalsView {
  /** Les annonces des opérations que ce compte voit, la plus récente d'abord. */
  arrivals: ArrivalView[];
  /** Ce compte peut orienter des familles vers un abri. */
  mayAnnounce: boolean;
}

export interface ArrivalsReader {
  username: string;
  mayAnnounce: boolean;
  reaches(incidentId: string): boolean;
  seesShelter(id: string): boolean;
  keepsShelter(id: string): boolean;
}

@Injectable()
export class ArrivalsService {
  private state: ArrivalsState;

  constructor(
    @Inject(ARRIVALS_STORE) private readonly store: ArrivalsStore,
    @Inject(FAMILY_SHELTERS) private readonly shelters: FamilyShelters,
    @Inject(FAMILIES_DIRECTORY) private readonly directory: FamiliesDirectory,
    @Inject(FAMILIES_EVENTS) private readonly events: FamiliesEvents,
    @Inject(FAMILIES_CLOCK) private readonly clock: FamiliesClock,
  ) {
    this.state = store.load();
  }

  view(reader: ArrivalsReader): ArrivalsView {
    const arrivals = [...this.state.items]
      .filter((a) => reader.reaches(a.incidentId) && reader.seesShelter(a.shelterId))
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
    return { arrivals: arrivals.map((a) => this.shown(a, reader)), mayAnnounce: reader.mayAnnounce };
  }

  /** Ce qu'un abri attend encore. */
  pending(shelterId: string): Arrival[] {
    return pendingFor(this.state, shelterId);
  }

  awaitedIn(shelterId: string): number {
    return awaitedIn(this.state, shelterId);
  }

  /** Ce qu'une opération a envoyé vers chaque abri et qui n'y est pas encore. */
  comingFrom(incidentId: string): { shelterId: string; name: string; people: number }[] {
    const by = new Map<string, number>();
    for (const a of this.state.items) if (a.incidentId === incidentId && awaited(a) > 0) by.set(a.shelterId, (by.get(a.shelterId) ?? 0) + awaited(a));
    return [...by].map(([shelterId, people]) => ({ shelterId, name: this.shelters.find(shelterId)?.nom ?? shelterId, people }));
  }

  /** Combien de personnes de ce bâtiment un abri attend ou a reçues, d'après les annonces faites depuis ce constat. */
  housedFrom(damageId: string, since: string): number {
    return this.state.items.reduce((n, a) => n + (a.damageId === damageId && a.at >= since ? sentBy(a) : 0), 0);
  }

  announce(input: ArrivalInput, reader: ArrivalsReader): ArrivalsView {
    if (!reader.reaches(input.incidentId)) throw new FamilyNotFoundError(`Incident introuvable : ${input.incidentId}`);
    const site = reader.seesShelter(input.shelterId) ? this.shelters.find(input.shelterId) : undefined;
    if (!site) throw new FamilyNotFoundError(`Abri introuvable : ${input.shelterId}`);
    const { state, arrival } = announce(this.state, input, this.author(reader.username), this.now());
    // Les places déjà promises ne se promettent pas deux fois.
    const free = Math.max(0, site.capacity - site.occupants - this.awaitedIn(site.id));
    if (input.people > free) throw new FamilyConflictError(free === 0 ? "Cet abri n'a plus de place. Choisissez-en un autre." : `Il ne reste que ${free} places dans cet abri. Répartissez les familles.`);
    this.commit(state);
    this.events.announced(arrival, site.nom);
    return this.view(reader);
  }

  /** Ils ne viennent plus : les places se libèrent. */
  close(id: string, reader: ArrivalsReader): ArrivalsView {
    const a = findArrival(this.state, id);
    if (!this.mayClose(a, reader)) throw new FamilyNotFoundError(`Annonce introuvable : ${id}`);
    this.commit(closeArrival(this.state, id, this.author(reader.username), this.now()));
    return this.view(reader);
  }

  /** Une famille annoncée est inscrite dans l'abri. */
  receive(shelterId: string, id: string, people: number): void {
    this.commit(receive(this.state, shelterId, id, people));
  }

  /** Une opération supprimée emporte ses annonces. */
  dropIncident(incidentId: string): number {
    const items = this.state.items.filter((a) => a.incidentId !== incidentId);
    const removed = this.state.items.length - items.length;
    if (removed > 0) this.commit({ ...this.state, items });
    return removed;
  }

  private mayClose(a: Arrival, reader: ArrivalsReader): boolean {
    return awaited(a) > 0 && (reader.keepsShelter(a.shelterId) || (reader.mayAnnounce && reader.reaches(a.incidentId)));
  }

  private shown(a: Arrival, reader: ArrivalsReader): ArrivalView {
    const { seeded: _seeded, ...rest } = a;
    return { ...rest, shelterName: this.shelters.find(a.shelterId)?.nom ?? a.shelterId, awaited: awaited(a), mayClose: this.mayClose(a, reader) };
  }

  private author(username: string) {
    return { by: username, byName: this.directory.nameOf(username) || username };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }

  private commit(state: ArrivalsState): void {
    this.state = state;
    this.store.save(state);
    this.events.changed();
  }
}
