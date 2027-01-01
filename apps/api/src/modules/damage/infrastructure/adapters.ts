// ============================================================================
// IRIS — adaptateurs du relevé des dommages vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { OrderService } from "@/modules/orders/application/order.service";
import type { DamageClock, DamageDirectory, DamageEvents, DamageIncidents, DamageWork, DamageWorks } from "@/modules/damage/ports/damage.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements DamageDirectory {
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

export class DomainDamageIncidents implements DamageIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived && inc.st !== "closed";
  }
}

/** Les bons de travail ouverts pour une fiche du relevé. */
export class OrderDamageWorks implements DamageWorks {
  constructor(private readonly orders: Pick<OrderService, "repairs">) {}

  async running(): Promise<DamageWork[]> {
    return (await this.orders.repairs()).flatMap((o) => (o.damageId && o.status !== "cancelled" ? [{ id: o.id, damageId: o.damageId, status: o.status, at: o.updatedAt, due: o.sla, ...(o.unitId ? { unitId: o.unitId } : {}) }] : []));
  }
}

/** Un événement temps réel : les postes ouverts relisent le relevé. */
export class RealtimeDamageEvents implements DamageEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "damage" });
  }
}

export class SystemClock implements DamageClock {
  now(): Date {
    return new Date();
  }
}
