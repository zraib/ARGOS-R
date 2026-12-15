// ============================================================================
// IRIS — le journal des mouvements suit la gestion des parcs
//
// Le domaine ne connaît pas le journal : c'est ce module, qui dépend de lui,
// qui s'inscrit à ses points d'accroche au démarrage (même inversion que la
// file du répartiteur et les boucles des missions) :
// - un article ajouté avec un stock, un stock corrigé à la main, un article
//   retiré avec ce qu'il restait : une correction au journal ;
// - une unité de démonstration dont le parc a des mouvements d'opérateurs
//   n'est pas retirée quand `SEED_DEMO_DATA=off`.
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { InventoryService } from "@/modules/inventory/application/inventory.service";

@Injectable()
export class InventoryRegistrar implements OnModuleInit {
  private readonly logger = new Logger("Inventory");

  constructor(
    private readonly domain: DomainService,
    private readonly inventory: InventoryService,
  ) {}

  onModuleInit(): void {
    this.domain.observeEquipment((change) => {
      const { item } = change;
      const written = this.inventory.parkChanged({
        kind: change.kind,
        item: { id: item.id, desig: item.desig, cat: item.cat, unitId: item.unitId, unit: item.unit, stock: item.stock, cond: item.cond },
        ...(change.kind === "stock" ? { before: change.before } : {}),
        by: change.by,
      });
      if (written) this.logger.log(`${item.id} (${change.kind}) inscrit au journal des mouvements.`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "unit" && this.inventory.documentsPark(id));
  }
}
