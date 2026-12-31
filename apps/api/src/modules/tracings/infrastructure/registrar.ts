// ============================================================================
// IRIS — la part des tracés dans une opération qui se ferme (ADR 0061)
//
// Un tracé prévu s'efface avec elle. Un barrage en place est toujours sur la
// route : il reste jusqu'à ce que son PC le dise levé. Un tracé militaire se
// lève AVANT la fin du PC FAR, sans quoi plus personne ne le ferait.
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { ClosingService } from "@/modules/domain/closing.service";
import { TracingsService } from "@/modules/tracings/application/tracings.service";
import type { Tracing } from "@/modules/tracings/domain/tracings";

/** Un tracé d'un PC militaire : le PC opérationnel ne le lèverait pas à sa place. */
const military = (t: Tracing): boolean => t.desk !== "pco";

@Injectable()
export class TracingsRegistrar implements OnModuleInit {
  constructor(
    private readonly tracings: TracingsService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.closing.register("les tracés", {
      standing: (incidentId) =>
        this.tracings.pending(incidentId).map((t) => ({
          kind: t.state === "active" ? "tracing" : "planned_tracing",
          fate: t.state === "active" ? "stays" : "ends",
          id: t.id,
          label: t.name,
          ...(t.state === "active" && military(t) ? { beforeFarEnds: true } : {}),
        })),
      settle: (incidentId) => void this.tracings.closeIncident(incidentId),
      retreat: {
        standing: (incidentId) =>
          this.tracings
            .pending(incidentId)
            .filter(military)
            .map((t) => ({ kind: t.state === "active" ? "tracing" : "planned_tracing", fate: t.state === "active" ? "blocks" : "ends", id: t.id, label: t.name })),
        settle: (incidentId) => void this.tracings.closeIncident(incidentId, military),
      },
    });
  }
}
