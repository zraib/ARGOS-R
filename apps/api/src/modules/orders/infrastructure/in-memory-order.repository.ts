// ============================================================================
// ARGOS — adaptateur de persistance : mémoire (+ instantané disque en dev)
//
// Implémente `OrderRepository`. C'est le module de BAS niveau : il dépend de
// l'abstraction définie par le métier, l'inverse n'est jamais vrai. Le service
// ne connaît pas ce fichier et ne l'importe nulle part.
// ============================================================================

import { Injectable } from "@nestjs/common";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { demoDataEnabled, noteDemoRemoval } from "@/common/demo-data";
import type { OrderSnapshot } from "@/modules/orders/domain/order";
import { demoOrders, isDemoOrder } from "@/modules/orders/infrastructure/demo-orders";
import type { OrderQuery, OrderRepository } from "@/modules/orders/ports/order-repository.port";

/**
 * Version du jeu de départ : à incrémenter quand les bons de démonstration
 * changent, pour que l'instantané dev écrit avec l'ancienne version soit
 * ignoré (même mécanique que `DOMAIN_SEED_VERSION`).
 */
const ORDERS_SEED_VERSION = 2;

interface OrdersSnapshotFile {
  seedVersion?: number;
  orders?: OrderSnapshot[];
}

@Injectable()
export class InMemoryOrderRepository implements OrderRepository {
  private readonly items = new Map<string, OrderSnapshot>();

  /**
   * Bons de démonstration semés seulement avec SEED_DEMO_DATA (voir
   * common/demo-data.ts). Sans démonstration, ceux qu'un instantané porte
   * encore tels que semés (`updatedAt` à l'origine des temps) sont retirés ; les autres sont le travail d'un
   * opérateur et restent.
   */
  constructor() {
    const demo = demoDataEnabled();
    const snap = loadDevState<OrdersSnapshotFile>("orders", {});
    const seeds = demo ? demoOrders(new Date()) : [];
    let source = seeds;
    let removed = 0;
    if (snap.orders) {
      // Ce qu'un opérateur a créé ou modifié est TOUJOURS repris — une montée
      // de version ne remplace que les bons de démonstration intacts.
      const kept = snap.orders.filter((o) => !isDemoOrder(o) || (demo && snap.seedVersion === ORDERS_SEED_VERSION));
      removed = demo ? 0 : snap.orders.length - kept.length;
      const present = new Set(kept.map((o) => o.id));
      source = snap.seedVersion === ORDERS_SEED_VERSION ? kept : [...kept, ...seeds.filter((o) => !present.has(o.id))];
    }
    for (const o of source) this.items.set(o.id, o);
    if (removed) noteDemoRemoval([`${removed} bon${removed > 1 ? "s" : ""} de travail`]);
    if (snap.seedVersion !== ORDERS_SEED_VERSION || removed) this.persist();
  }

  async findById(id: string): Promise<OrderSnapshot | null> {
    return this.items.get(id) ?? null;
  }

  async findAll(query: OrderQuery = {}): Promise<OrderSnapshot[]> {
    return [...this.items.values()]
      .filter(
        (o) =>
          (query.status === undefined || o.status === query.status) &&
          (query.priority === undefined || o.priority === query.priority) &&
          (query.unitId === undefined || o.unitId === query.unitId) &&
          (query.incidentId === undefined || o.incidentId === query.incidentId),
      )
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : a.id < b.id ? 1 : -1));
  }

  async lastSequence(): Promise<number> {
    let max = 0;
    for (const id of this.items.keys()) {
      const n = parseInt(id.replace(/\D/g, ""), 10);
      if (!Number.isNaN(n) && n > max) max = n;
    }
    return max;
  }

  async save(order: OrderSnapshot): Promise<void> {
    this.items.set(order.id, order);
    this.persist();
  }

  private persist(): void {
    saveDevState("orders", { seedVersion: ORDERS_SEED_VERSION, orders: [...this.items.values()] });
  }
}
