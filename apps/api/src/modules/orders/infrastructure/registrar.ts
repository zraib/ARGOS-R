// ============================================================================
// IRIS — les bons de travail suivent l'heure et les opérations (ADR 0066)
//
// - chaque minute, un bon dont l'échéance vient de passer est signalé ;
// - une opération qui se ferme arrête le travail commandé pour elle, et le PC
//   FAR qui se retire celui des unités militaires (ADR 0061 et 0063) ;
// - un incident supprimé arrête les siens de la même façon.
// ============================================================================

import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { CLOSED_REASON, ClosingService, RETREAT_REASON, type StandingEntry } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { OrderService } from "@/modules/orders/application/order.service";

const SWEEP_MS = 60_000;

@Injectable()
export class OrdersRegistrar implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("WorkOrders");
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly orders: OrderService,
    private readonly closing: ClosingService,
    private readonly domain: DomainService,
  ) {}

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  onModuleInit(): void {
    this.closing.register("les bons de travail", {
      standing: (incidentId) => this.lines(incidentId),
      settle: async (incidentId, by) => void (await this.orders.closeIncident(incidentId, CLOSED_REASON, by.username)),
      retreat: {
        standing: (incidentId) => this.lines(incidentId, "military"),
        settle: async (incidentId, by) => void (await this.orders.closeIncident(incidentId, RETREAT_REASON, by.username, "military")),
      },
    });
    this.domain.registerIncidentCascade(async (incidentId) => {
      const n = await this.orders.closeIncident(incidentId, "Incident supprimé.", "IRIS");
      if (n) this.logger.log(`${incidentId} supprimé : ${n} bon(s) de travail annulé(s).`);
    });
    this.timer = setInterval(() => {
      void this.orders.alertLate().catch((e: Error) => this.logger.error(`Échéances non relevées : ${e.message}`));
    }, SWEEP_MS);
    // La cadence ne retient pas le processus (arrêt, fin des tests).
    this.timer.unref?.();
  }

  private async lines(incidentId: string, side?: "military"): Promise<StandingEntry[]> {
    return (await this.orders.openOn(incidentId, side)).map(({ order, side: of }) => ({
      kind: order.status === "done" ? "work_to_check" : "work_order",
      fate: order.status === "done" ? "stays" : "ends",
      id: order.id,
      label: `${order.subject} — ${order.unit}`,
      ...(order.unitId ? { means: [{ kind: "unit" as const, id: order.unitId }] } : {}),
      militaryOnly: of === "military",
    }));
  }
}
