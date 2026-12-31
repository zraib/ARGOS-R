// ============================================================================
// IRIS — adaptateurs du journal des mouvements de stock vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { MovementNotFoundError } from "@/modules/inventory/domain/movements";
import type {
  InventoryClock,
  InventoryDirectory,
  InventoryEvents,
  InventoryIncidents,
  InventoryParks,
  ParkItem,
  ParkRef,
} from "@/modules/inventory/ports/inventory.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements InventoryDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return leadLabel(p);
    } catch {
      // Compte absent du registre (jeton de développement) : le matricule.
      return username;
    }
  }
}

/** Les parcs d'équipement tenus par le domaine. */
export class DomainParks implements InventoryParks {
  constructor(
    private readonly domain: Pick<DomainService, "findEquipment" | "findUnit" | "listUnits" | "shiftEquipmentStock" | "receiveEquipment">,
  ) {}

  item(itemId: string): ParkItem | undefined {
    const e = this.domain.findEquipment(itemId);
    return e ? { id: e.id, desig: e.desig, cat: e.cat, unitId: e.unitId, stock: e.stock, cond: e.cond } : undefined;
  }

  unitName(unitId: string): string | undefined {
    return this.domain.findUnit(unitId)?.nom;
  }

  list(): ParkRef[] {
    return this.domain.listUnits().map((u) => ({ unitId: u.id, name: u.nom }));
  }

  shift(itemId: string, delta: number): number {
    const stock = this.domain.shiftEquipmentStock(itemId, delta);
    if (stock === undefined) throw new MovementNotFoundError(`Article ${itemId} introuvable.`);
    return stock;
  }

  receive(unitId: string, model: Pick<ParkItem, "desig" | "cat" | "cond">, qty: number): { itemId: string; stock: number } {
    const e = this.domain.receiveEquipment(unitId, model, qty);
    if (!e) throw new MovementNotFoundError(`Parc ${unitId} inconnu.`);
    return { itemId: e.id, stock: e.stock };
  }
}

/** Les incidents tenus par le domaine. */
export class DomainIncidents implements InventoryIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  labelOf(incidentId: string): string | undefined {
    const inc = this.domain.findIncident(incidentId);
    return inc ? `${inc.id} · ${inc.titre}` : undefined;
  }
}

/**
 * Un événement temps réel : les postes ouverts relisent le journal. Le stock
 * des articles, lui, part avec l'événement du domaine.
 */
export class RealtimeInventoryEvents implements InventoryEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "inventory" });
  }
}

export class SystemClock implements InventoryClock {
  now(): Date {
    return new Date();
  }
}
