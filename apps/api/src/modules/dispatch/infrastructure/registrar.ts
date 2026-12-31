// ============================================================================
// IRIS — la file du répartiteur suit ses incidents et ses ordres
//
// Ni le domaine ni les missions ne connaissent la file : c'est ce module, qui
// dépend d'eux, qui s'inscrit à leurs points d'accroche au démarrage (même
// inversion que les boucles des missions) :
// - un incident supprimé emporte ses besoins ;
// - un incident de démonstration pour lequel des opérateurs ont inscrit des
//   besoins n'est pas retiré quand `SEED_DEMO_DATA=off` ;
// - un ordre refusé par l'unité, ou annulé par son émetteur, remet dans la
//   file le besoin qu'il servait ;
// - un incident clos retire ce que l'opération demandait pour elle-même, et
//   laisse ce qu'attend un abri ou un hôpital qui reste ouvert (ADR 0061).
//
// Il tient aussi la cadence des alertes : chaque minute, les demandes restées
// sans réponse passé leur délai sont signalées au niveau au-dessus.
// ============================================================================

import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { CLOSED_REASON, ClosingService, RETREAT_REASON, type StandingEntry } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";
import { DispatchService } from "@/modules/dispatch/application/dispatch.service";
import type { DispatchNeed } from "@/modules/dispatch/domain/needs";
import { DISPATCH_CLOCK, type DispatchClock } from "@/modules/dispatch/ports/dispatch.ports";

const SWEEP_MS = 60_000;

const line = ({ need, stays }: { need: DispatchNeed; stays: boolean }): StandingEntry => ({
  kind: "request",
  fate: stays ? "stays" : "ends",
  id: need.id,
  label: need.entity ? `${need.label} — ${need.entity.name}` : need.label,
  militaryOnly: need.from === "military" && need.to === "military",
});

@Injectable()
export class DispatchRegistrar implements OnModuleInit, OnModuleDestroy {
  private stop: (() => void) | undefined;
  private readonly logger = new Logger("DispatchQueue");

  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
    private readonly dispatch: DispatchService,
    private readonly closing: ClosingService,
    @Inject(DISPATCH_CLOCK) private readonly clock: DispatchClock,
  ) {}

  onModuleDestroy(): void {
    this.stop?.();
  }

  onModuleInit(): void {
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.dispatch.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} besoin(s) retiré(s) de la file.`);
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.dispatch.documents(id));
    this.closing.register("la file des demandes", {
      standing: (incidentId) => this.dispatch.waiting(incidentId).map(line),
      settle: (incidentId, by) => {
        const n = this.dispatch.closeIncident(incidentId, CLOSED_REASON, by.username);
        if (n > 0) this.logger.log(`${incidentId} clos : ${n} demande(s) retirée(s) de la file.`);
      },
      retreat: {
        standing: (incidentId) => this.dispatch.waitingOnFar(incidentId).map(line),
        settle: (incidentId, by) => void this.dispatch.farLeaves(incidentId, RETREAT_REASON, by.username),
      },
    });
    this.stop = this.clock.every(SWEEP_MS, () => {
      const alerts = this.dispatch.alertOverdue();
      if (alerts > 0) this.logger.log(`${alerts} demande(s) sans réponse : niveau au-dessus alerté.`);
    });
    this.missions.observe((event) => {
      if (event.mission.kind !== "order") return;
      const cause = event.type === "mission.declined" ? "declined" : event.type === "mission.cancelled" ? "cancelled" : null;
      if (!cause) return;
      if (this.dispatch.orderDropped(event.mission.id, cause, event.mission.reason ?? "", event.actor)) {
        this.logger.log(`${event.mission.id} ${cause === "declined" ? "refusé" : "annulé"} : son besoin revient dans la file.`);
      }
    });
  }
}
