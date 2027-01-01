// ============================================================================
// IRIS — les familles et les proches suivent leurs incidents et leurs abris
//
// Le domaine ne connaît pas ce module : c'est lui qui s'inscrit à ses points
// d'accroche au démarrage.
// - la fiche d'un abri ne déclare pas moins d'hébergés qu'il n'y a de
//   personnes inscrites ;
// - un incident supprimé emporte ses recherches de proches et ses arrivées ; un incident de
//   démonstration dont une équipe se sert n'est pas retiré ;
// - une opération qui se ferme dit qui fait encore route vers un abri : l'abri
//   les attend toujours ;
// - chaque minute, les demandes ouvertes se relisent, et une nouvelle
//   ressemblance alerte l'équipe.
// ============================================================================

import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ClosingService } from "@/modules/domain/closing.service";
import { DomainService } from "@/modules/domain/domain.service";
import { ArrivalsService } from "@/modules/families/application/arrivals.service";
import { HouseholdsService } from "@/modules/families/application/households.service";
import { RelativesService } from "@/modules/families/application/relatives.service";
import { FAMILIES_CLOCK, type FamiliesClock } from "@/modules/families/ports/families.ports";

const REVIEW_MS = 60_000;

@Injectable()
export class FamiliesRegistrar implements OnModuleInit, OnModuleDestroy {
  private stop: (() => void) | undefined;
  private readonly logger = new Logger("Relatives");

  constructor(
    private readonly domain: DomainService,
    private readonly households: HouseholdsService,
    private readonly relatives: RelativesService,
    private readonly arrivals: ArrivalsService,
    private readonly closing: ClosingService,
    @Inject(FAMILIES_CLOCK) private readonly clock: FamiliesClock,
  ) {}

  onModuleInit(): void {
    this.domain.registerShelterCensus((shelterId) => this.households.registered(shelterId));
    this.domain.registerIncidentCascade(async (incidentId) => {
      const removed = this.relatives.dropIncident(incidentId);
      if (removed > 0) this.logger.log(`${incidentId} : ${removed} recherche(s) de proche retirée(s).`);
      this.arrivals.dropIncident(incidentId);
    });
    this.closing.register("les arrivées aux abris", {
      standing: (incidentId) => this.arrivals.comingFrom(incidentId).map((x) => ({ kind: "arriving", fate: "stays", id: x.shelterId, label: x.name, count: x.people, means: [{ kind: "shelter", id: x.shelterId }] })),
    });
    this.domain.registerDemoUsage((kind, id) => kind === "incident" && this.relatives.documents(id));
    this.stop = this.clock.every(REVIEW_MS, () => {
      const alerts = this.relatives.review();
      if (alerts > 0) this.logger.log(`${alerts} recherche(s) de proche : nouvelle piste signalée.`);
    });
  }

  onModuleDestroy(): void {
    this.stop?.();
  }
}
