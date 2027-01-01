// ============================================================================
// IRIS — adaptateurs des bons de travail vers le reste de l'API
//
// Un bon que personne ne reçoit ne fait travailler personne : chaque pas est
// dit à celui qui doit agir ensuite (ADR 0066). La logistique approuve et
// contrôle ; l'unité, son responsable et celui de son parc, exécutent.
// ============================================================================

import { Logger } from "@nestjs/common";
import { farBase } from "@/modules/domain/command.rules";
import type { DomainService } from "@/modules/domain/domain.service";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { OrderSnapshot } from "@/modules/orders/domain/order";
import type { OrderEvent, OrderEventPublisher } from "@/modules/orders/ports/order-events.port";
import type { OrderUnit, OrderUnits } from "@/modules/orders/ports/order-units.port";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService, WorkOrderStep } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";
import { isRequested, sideOfCorps } from "@/shared/sides";

const MILITARY_LOGISTICS: readonly Role[] = ["far_logistique", "pct_logistique"];
const CIVIL_LOGISTICS: readonly Role[] = ["pco_logistique"];

/** Les unités du registre. */
export class DomainOrderUnits implements OrderUnits {
  constructor(private readonly domain: Pick<DomainService, "findUnit">) {}

  find(unitId: string): OrderUnit | undefined {
    const u = this.domain.findUnit(unitId);
    return u && { name: u.nom, side: sideOfCorps(u.corps), requestsOnly: isRequested(u.corps) };
  }
}

/** Ce qu'un pas veut dire, et pour qui ; `null` : personne n'a rien à faire de plus. */
function stepOf({ type, order, before }: OrderEvent): { step: WorkOrderStep; to: readonly ("unit" | "logistics")[]; note?: string } | null {
  switch (type) {
    case "order.created":
      return order.status === "requested" ? { step: "requested", to: ["logistics"] } : { step: "given", to: ["unit"] };
    case "order.cancelled":
      return { step: "cancelled", to: before?.status === "requested" ? ["logistics", "unit"] : ["unit"], note: order.cancelReason };
    case "order.late":
      return { step: "late", to: ["unit", "logistics"] };
    case "order.amended":
      if (order.unitId !== before?.unitId) return { step: "given", to: ["unit"] };
      return order.status !== "requested" && (order.sla !== before?.sla || order.subject !== before?.subject) ? { step: "changed", to: ["unit"] } : null;
    case "order.status_changed":
      if (before?.status === "requested") return { step: "approved", to: ["unit"] };
      if (before?.status === "done" && order.status === "inprogress") return { step: "returned", to: ["unit"], note: order.returnReason };
      return order.status === "done" ? { step: "done", to: ["logistics"] } : null;
    case "order.assigned":
      return null;
  }
}

export class AccountOrderEvents implements OrderEventPublisher {
  private readonly logger = new Logger("WorkOrders");

  constructor(
    private readonly domain: Pick<DomainService, "findIncident" | "listIncidents" | "entitiesOnIncident" | "regionOfEntity" | "sideOf">,
    private readonly users: Pick<UsersService, "ownProfile" | "holdersOf" | "listDeployedOn" | "listByRole" | "listByRegion">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  /** Le bon est déjà écrit : une alerte qui ne part pas se signale, et ne remet pas en cause l'écriture. */
  async publish(event: OrderEvent): Promise<void> {
    try {
      this.realtime?.emit({ kind: "workorders" });
      // Ceux qui lisent le relevé ne lisent pas tous les bons : la fiche dit où en est le travail.
      if (event.order.damageId) this.realtime?.emit({ kind: "damage" });
      const said = stepOf(event);
      if (said) this.tell(event, said);
    } catch (e) {
      this.logger.error(`${event.type} ${event.order.id} : ${(e as Error).message}`);
    }
  }

  private tell({ order, before, actor }: OrderEvent, { step, to, note }: NonNullable<ReturnType<typeof stepOf>>): void {
    const me = actor?.toLowerCase();
    const push = (matricules: string[], what: WorkOrderStep, o: OrderSnapshot) => {
      const others = [...new Set(matricules.map((m) => m.toLowerCase()))].filter((m) => m !== me);
      if (others.length === 0) return;
      this.notices.push(others, {
        kind: "work_order",
        step: what,
        orderId: o.id,
        subject: o.subject,
        unit: o.unit,
        byName: actor ? accountName(this.users, actor) : "",
        ...(note ? { note } : {}),
        ...(o.unitId ? { about: [o.unitId] } : {}),
      });
    };
    push(to.flatMap((who) => (who === "unit" ? this.unit(order) : this.logistics(order))), step, order);
    // Le travail passe à une autre unité : la première apprend qu'il n'est plus à elle.
    if (before?.unitId && before.unitId !== order.unitId) push(this.unit(before), "withdrawn", before);
  }

  /** Le responsable de l'unité et celui de son parc. */
  private unit({ unitId }: OrderSnapshot): string[] {
    return unitId ? [...this.users.holdersOf("unit", unitId), ...this.users.holdersOf("equipment", unitId)] : [];
  }

  /**
   * La logistique qui suit ce bon : celle de l'opération pour laquelle il est
   * ouvert, sinon de celle que l'unité sert ; hors opération, toutes celles du
   * même côté, puisqu'aucune n'est désignée.
   */
  private logistics(order: OrderSnapshot): string[] {
    const { unitId } = order;
    const incident = order.incidentId
      ? this.domain.findIncident(order.incidentId)
      : unitId
        ? this.domain.listIncidents().find((i) => !i.archived && i.st !== "closed" && this.domain.entitiesOnIncident(i.id).includes(unitId))
        : undefined;
    if (unitId && this.domain.sideOf("unit", unitId) === "civil") {
      const region = incident?.region ?? this.domain.regionOfEntity("unit", unitId);
      return region ? this.users.listByRegion(region, CIVIL_LOGISTICS).map((u) => u.matricule) : [];
    }
    const seated = incident
      ? [...this.users.listDeployedOn(incident.id), ...this.users.listDeployedOn(farBase(incident))].filter((u) => u.roles.some((r) => MILITARY_LOGISTICS.includes(r as Role)))
      : [];
    return (seated.length > 0 ? seated : MILITARY_LOGISTICS.flatMap((r) => this.users.listByRole(r))).map((u) => u.matricule);
  }
}
