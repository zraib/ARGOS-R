// ============================================================================
// IRIS — cas d'usage : le registre des familles d'un abri
//
// La fiche de l'abri porte le nombre d'hébergés, et c'est lui que lisent la
// carte, les tableaux et les besoins du jour. Le registre le fait suivre : une
// famille qui arrive l'augmente, une famille qui part le diminue. Un abri qu'on
// inscrit après coup a déjà compté ses familles : on le dit, et le nombre ne
// bouge pas. Il ne descend jamais sous le nombre de personnes inscrites.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  announcedTo,
  change,
  depart,
  familiesOf,
  FamilyConflictError,
  FamilyNotFoundError,
  FamilyValidationError,
  find,
  register,
  registeredIn,
  type Household,
  type HouseholdInput,
  type HouseholdsState,
} from "@/modules/families/domain/households";
import { ArrivalsService } from "@/modules/families/application/arrivals.service";
import { awaited } from "@/modules/families/domain/arrivals";
import type { Trace } from "@/modules/families/domain/relatives";
import {
  FAMILIES_CLOCK,
  FAMILIES_DIRECTORY,
  FAMILIES_EVENTS,
  FAMILY_SHELTERS,
  HOUSEHOLDS_STORE,
  type FamiliesClock,
  type FamiliesDirectory,
  type FamiliesEvents,
  type FamilyShelters,
  type HouseholdsStore,
  type ShelterSite,
} from "@/modules/families/ports/families.ports";

/** Une famille telle que l'écran la reçoit ; sans le nom ni la remarque pour qui ne les lit pas. */
export interface HouseholdView extends Omit<Household, "head" | "note" | "seeded" | "left"> {
  head?: string;
  note?: string;
  left?: Household["left"] & { shelterName?: string };
  namesHidden?: true;
}

export interface AnnouncedView extends HouseholdView {
  /** L'abri qu'elle a quitté. */
  from: string;
}

/** Des personnes que le terrain envoie, à inscrire famille par famille. */
export interface ExpectedView {
  /** « AR-… », à rendre à l'inscription (`arrivalId`). */
  id: string;
  /** Le bâtiment et le lieu qu'elles quittent. */
  from: string;
  people: number;
  awaited: number;
  at: string;
  byName: string;
}

export interface HouseholdsView {
  shelterId: string;
  capacity: number;
  /** Le nombre d'hébergés que porte la fiche de l'abri. */
  occupants: number;
  /** Les personnes inscrites par famille, présentes. */
  registered: number;
  /** Les familles présentes, puis celles qui sont parties. */
  families: HouseholdView[];
  /** Parties d'un autre abri pour celui-ci, à recevoir. */
  announced: AnnouncedView[];
  /** Envoyées par le terrain, pas encore toutes inscrites. */
  expected: ExpectedView[];
  canKeep: boolean;
}

export interface HouseholdsReader {
  username: string;
  readsNames: boolean;
  canKeep: boolean;
}

export interface NewHousehold extends HouseholdInput {
  /** Déjà comptée parmi les hébergés de l'abri : on l'inscrit, le nombre ne bouge pas. */
  alreadyCounted?: boolean;
  /** Annoncée par un autre abri : sa fiche de départ. */
  fromId?: string;
  /** Envoyée par le terrain : l'annonce qu'elle fait baisser. */
  arrivalId?: string;
}

/** Les familles parties restent lisibles, sans noyer celles qui sont là. */
const LEFT_SHOWN = 200;

@Injectable()
export class HouseholdsService {
  private state: HouseholdsState;

  constructor(
    @Inject(HOUSEHOLDS_STORE) private readonly store: HouseholdsStore,
    @Inject(FAMILY_SHELTERS) private readonly shelters: FamilyShelters,
    @Inject(FAMILIES_DIRECTORY) private readonly directory: FamiliesDirectory,
    @Inject(FAMILIES_EVENTS) private readonly events: FamiliesEvents,
    @Inject(FAMILIES_CLOCK) private readonly clock: FamiliesClock,
    private readonly arrivals: ArrivalsService,
  ) {
    this.state = store.load();
  }

  view(shelterId: string, reader: HouseholdsReader): HouseholdsView {
    const site = this.site(shelterId);
    const all = familiesOf(this.state, shelterId);
    const left = all.filter((h) => h.left).sort((a, b) => b.left!.at.localeCompare(a.left!.at));
    return {
      shelterId,
      capacity: site.capacity,
      occupants: site.occupants,
      registered: this.registered(shelterId),
      families: [...all.filter((h) => !h.left), ...left.slice(0, LEFT_SHOWN)].map((h) => this.shown(h, reader)),
      announced: announcedTo(this.state, shelterId).map((h) => ({ ...this.shown(h, reader), from: this.shelters.find(h.shelterId)?.nom ?? h.shelterId })),
      expected: this.arrivals.pending(shelterId).map((a) => ({ id: a.id, from: a.from, people: a.people, awaited: awaited(a), at: a.at, byName: a.byName })),
      canKeep: reader.canKeep,
    };
  }

  registered(shelterId: string): number {
    return registeredIn(this.state, shelterId);
  }

  arrive(shelterId: string, input: NewHousehold, reader: HouseholdsReader): HouseholdsView {
    const site = this.site(shelterId);
    const { state, family } = register(this.state, shelterId, input, input.fromId, this.author(reader), this.now());
    // Une famille annoncée arrive : elle n'est pas encore comptée ici.
    const counted = input.alreadyCounted === true && !input.fromId && !input.arrivalId;
    const occupants = this.fit(site, counted ? Math.max(site.occupants, registeredIn(state, shelterId)) : site.occupants + family.people);
    if (input.arrivalId) this.arrivals.receive(shelterId, input.arrivalId, family.people);
    return this.apply(state, site, occupants, reader);
  }

  change(shelterId: string, id: string, input: Partial<HouseholdInput>, reader: HouseholdsReader): HouseholdsView {
    const site = this.site(shelterId);
    const before = find(this.state, shelterId, id);
    const { state, family } = change(this.state, before, input, this.now());
    return this.apply(state, site, this.fit(site, site.occupants + family.people - before.people), reader);
  }

  depart(shelterId: string, id: string, input: { to: string; shelterId?: string; place?: string }, reader: HouseholdsReader): HouseholdsView {
    const site = this.site(shelterId);
    if (input.shelterId && !this.shelters.find(input.shelterId)) throw new FamilyValidationError(`Abri introuvable : ${input.shelterId}`);
    const { state, family } = depart(this.state, find(this.state, shelterId, id), input, this.author(reader), this.now());
    return this.apply(state, site, Math.max(registeredIn(state, shelterId), site.occupants - family.people), reader);
  }

  /** Les familles, comme des traces pour la recherche d'un proche ; une famille transférée n'en laisse qu'une. */
  traces(): Trace[] {
    const byId = new Map(this.state.items.map((h) => [h.id, h]));
    const root = (h: Household): string => {
      const from = h.fromId ? byId.get(h.fromId) : undefined;
      return from ? root(from) : h.id;
    };
    return this.state.items.flatMap((h): Trace[] => {
      if (h.left?.receivedAs) return [];
      const site = this.shelters.find(h.shelterId);
      const here = { id: h.shelterId, name: site?.nom ?? h.shelterId };
      const bound = h.left?.shelterId ? this.shelters.find(h.left.shelterId) : undefined;
      return [
        {
          key: `family:${root(h)}`,
          source: "shelter",
          state: h.left ? "left" : "sheltered",
          name: h.head,
          place: here,
          ...(h.left ? { to: { kind: h.left.to, ...(bound ? { name: bound.nom } : h.left.place ? { name: h.left.place } : {}) } } : {}),
          people: h.people,
          reference: h.id,
          at: h.updatedAt,
        },
      ];
    });
  }

  private site(id: string): ShelterSite {
    const s = this.shelters.find(id);
    if (!s) throw new FamilyNotFoundError(`Abri introuvable : ${id}`);
    return s;
  }

  /** Le nombre d'hébergés suit le registre, dans la limite de la capacité. */
  private fit(site: ShelterSite, occupants: number): number {
    if (occupants > site.occupants && occupants > site.capacity) {
      const free = Math.max(0, site.capacity - site.occupants);
      throw new FamilyConflictError(
        free === 0
          ? "L'abri est plein. Orientez la famille vers un autre abri, ou corrigez la capacité de celui-ci."
          : `Il ne reste que ${free} place${free > 1 ? "s" : ""}. Orientez la famille vers un autre abri, ou corrigez la capacité de celui-ci.`,
      );
    }
    return occupants;
  }

  private apply(state: HouseholdsState, site: ShelterSite, occupants: number, reader: HouseholdsReader): HouseholdsView {
    this.state = state;
    this.store.save(state);
    if (occupants !== site.occupants) this.shelters.setOccupants(site.id, occupants);
    this.events.changed();
    return this.view(site.id, reader);
  }

  private author(reader: HouseholdsReader) {
    return { by: reader.username, byName: this.directory.nameOf(reader.username) || reader.username };
  }

  private now(): string {
    return this.clock.now().toISOString();
  }

  private shown(h: Household, reader: HouseholdsReader): HouseholdView {
    const { head, note, seeded: _seeded, left, ...rest } = h;
    const names = reader.readsNames || reader.canKeep;
    const { place, ...where } = left ?? {};
    return {
      ...rest,
      ...(names ? { head, ...(note ? { note } : {}) } : { namesHidden: true as const }),
      ...(left
        ? {
            left: {
              ...(where as NonNullable<Household["left"]>),
              ...(names && place ? { place } : {}),
              ...(left.shelterId ? { shelterName: this.shelters.find(left.shelterId)?.nom ?? left.shelterId } : {}),
            },
          }
        : {}),
    };
  }
}
