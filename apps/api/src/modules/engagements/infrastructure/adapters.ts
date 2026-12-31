// ============================================================================
// IRIS — adaptateurs du registre des engagements vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { InventoryService } from "@/modules/inventory/application/inventory.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { RosterService } from "@/modules/roster/application/roster.service";
import type { CardEngagementFacts, CardEvent, HolderFacts, PersonCard, VehicleCard } from "@/modules/engagements/domain/cards";
import type { EngagementHolderKind } from "@/modules/engagements/domain/engagements";
import type {
  CardDescription,
  CardRef,
  EngagementCards,
  EngagementIncidents,
  EngagementStock,
  EngagementsClock,
  EngagementsDirectory,
  EngagementsEvents,
  IncidentFacts,
  StockItem,
} from "@/modules/engagements/ports/engagements.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements EngagementsDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return leadLabel(p);
    } catch {
      // Compte absent du registre (jeton de développement, « système ») : le matricule.
      return username;
    }
  }
}

/** Les fiches nommées tenues par la liste nominative et les parcs de véhicules. */
export class RosterCards implements EngagementCards {
  constructor(
    private readonly roster: Pick<
      RosterService,
      "refusal" | "describe" | "engage" | "release" | "attach" | "people" | "person" | "allVehicles" | "vehicle" | "allHolders"
    >,
  ) {}

  refusal(ref: CardRef): { reason: string; missing: boolean } | null {
    return this.roster.refusal(ref);
  }

  describe(ref: CardRef): CardDescription | undefined {
    return this.roster.describe(ref);
  }

  engage(requests: readonly (CardRef & { engagement: CardEngagementFacts })[], username: string): void {
    this.roster.engage(requests, username);
  }

  release(ref: CardRef, engagementId: string, back: string, username: string): void {
    this.roster.release(ref, engagementId, back, username);
  }

  attach(ref: CardRef, engagement: CardEngagementFacts): void {
    this.roster.attach(ref, engagement);
  }

  people(only?: { kind: EngagementHolderKind; id: string }): PersonCard[] {
    return this.roster.people(only);
  }

  person(id: string): (PersonCard & { history: CardEvent[] }) | undefined {
    return this.roster.person(id);
  }

  vehicles(): VehicleCard[] {
    return this.roster.allVehicles();
  }

  vehicle(id: string): (VehicleCard & { history: CardEvent[] }) | undefined {
    return this.roster.vehicle(id);
  }

  holders(): HolderFacts[] {
    return this.roster.allHolders();
  }
}

/** Un compte qui inscrit au journal des mouvements pour le registre des engagements : sans limite de parc. */
const recorder = (username: string) => ({ username, canRecord: true, restricted: false, park: null, sees: () => true, seesPark: () => true, tends: () => true });

/** Le matériel des parcs (domaine) et son journal des mouvements (ADR 0025). */
export class ParkStock implements EngagementStock {
  constructor(
    private readonly domain: Pick<DomainService, "listEquipment" | "findEquipment" | "findUnit">,
    private readonly inventory: Pick<InventoryService, "record">,
  ) {}

  private item(e: { id: string; desig: string; cat: string; cond: string; unitId: string; unit: string; stock: number; threshold: number }): StockItem {
    return { id: e.id, desig: e.desig, cat: e.cat, cond: e.cond, unitId: e.unitId, unitName: this.domain.findUnit(e.unitId)?.nom ?? e.unit, stock: e.stock, threshold: e.threshold };
  }

  find(itemId: string): StockItem | undefined {
    const e = this.domain.findEquipment(itemId);
    return e ? this.item(e) : undefined;
  }

  list(): StockItem[] {
    return this.domain.listEquipment().map((e) => this.item(e));
  }

  out(itemId: string, qty: number, incidentId: string, note: string, username: string): void {
    this.inventory.record({ type: "out", itemId, qty, incidentId, note }, recorder(username));
  }

  back(itemId: string, qty: number, from: string, note: string, username: string): void {
    this.inventory.record({ type: "in", itemId, qty, place: from, note }, recorder(username));
  }
}

/** Les incidents tenus par le domaine. */
export class DomainIncidents implements EngagementIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident" | "listIncidents">) {}

  private facts(i: { id: string; titre: string; st: string; archived?: boolean; type: string; sev: string; region: string }): IncidentFacts {
    return { id: i.id, label: `${i.id} · ${i.titre}`, open: i.st !== "closed" && !i.archived, type: i.type, sev: i.sev, region: i.region };
  }

  find(incidentId: string): IncidentFacts | undefined {
    const i = this.domain.findIncident(incidentId);
    return i ? this.facts(i) : undefined;
  }

  open(): IncidentFacts[] {
    return this.domain
      .listIncidents()
      .map((i) => this.facts(i))
      .filter((i) => i.open)
      .sort((a, b) => a.id.localeCompare(b.id));
  }
}

/** Un événement temps réel : les écrans qui montrent les engagements relisent. */
export class RealtimeEngagementsEvents implements EngagementsEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "engagements" });
  }
}

export class SystemClock implements EngagementsClock {
  now(): Date {
    return new Date();
  }
}
