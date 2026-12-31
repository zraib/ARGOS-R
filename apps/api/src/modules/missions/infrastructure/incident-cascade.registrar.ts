// ============================================================================
// ARGOS — inscription de la cascade « incident supprimé » (lot G2)
//
// POURQUOI CE FICHIER EXISTE
// Supprimer un incident doit annuler puis purger ses boucles. Mais le module
// `missions` importe déjà `domain` : un appel direct de domain vers missions
// créerait un cycle, et `forwardRef` ne ferait que le masquer.
//
// L'inversion est donc franche : le domaine expose un point d'accroche
// (`registerIncidentCascade`), et c'est le module DÉPENDANT qui vient s'y
// inscrire au démarrage. Le domaine continue d'ignorer ce qu'est une mission ;
// aucun cycle n'est créé.
//
// Clore un incident passe par la même porte (`ClosingService`, ADR 0061) : ce
// module dit quelles unités l'opération tient, et les relève quand elle finit ;
// les militaires partent avec leur PC FAR (ADR 0063).
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { CLOSED_REASON, ClosingService, RETREAT_REASON, type ClosingActor, type StandingEntry } from "@/modules/domain/closing.service";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";

/** États d'une boucle qui attend encore quelque chose de son destinataire. */
const OPEN_STATES = new Set(["issued", "accepted", "in_progress"]);

@Injectable()
export class IncidentCascadeRegistrar implements OnModuleInit {
  private readonly logger = new Logger("MissionCascade");

  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
    private readonly closing: ClosingService,
  ) {}

  onModuleInit(): void {
    this.closing.register("les ordres", {
      standing: (incidentId) => this.engaged(incidentId),
      settle: (incidentId, by) => this.relieve(incidentId, by),
      retreat: {
        standing: async (incidentId) => (await this.engaged(incidentId)).filter((e) => this.military(e.id)),
        settle: (incidentId, by) => this.retreat(incidentId, by),
      },
    });
    this.domain.registerIncidentCascade(async (incidentId) => {
      // Annuler AVANT de purger : l'annulation trace le motif dans le fil et
      // dans le canal, la purge ne laisserait rien. On veut savoir POURQUOI
      // des boucles ont disparu.
      const cancelled = await this.missions.cancelAllForIncident(
        incidentId,
        "Incident supprimé",
        "système",
      );
      const purged = await this.missions.purgeIncident(incidentId);
      this.logger.log(`${incidentId} : ${cancelled} boucle(s) annulée(s), ${purged} purgée(s).`);
    });
    // Une boucle ancrée à un incident de démonstration, ou adressée à l'une
    // de ses entités, est le travail d'un opérateur : SEED_DEMO_DATA=off ne
    // retire pas ce à quoi elle se rattache.
    this.domain.registerDemoUsage(async (kind, id) => {
      const missions = await this.missions.list(kind === "incident" ? { incidentId: id } : {});
      return kind === "incident" ? missions.length > 0 : missions.some((m) => m.from.entity === id || m.to.entity === id);
    });
    // Une entité qu'une boucle ouverte attend (ordre, demande, transfert) ne
    // se retire pas : la boucle resterait sans destinataire (ADR 0032).
    this.domain.registerRemovalGuard(async (_kind, id) => {
      const open = (await this.missions.list({})).filter((m) => OPEN_STATES.has(m.state) && (m.from.entity === id || m.to.entity === id)).length;
      return open > 0 ? `${open} boucle${open > 1 ? "s" : ""} ouverte${open > 1 ? "s" : ""} (ordre, demande ou transfert) à clore` : undefined;
    });
  }

  /** Les unités que l'opération tient : celles qu'un ordre y envoie, et celles que sa fiche nomme. */
  private async engaged(incidentId: string): Promise<StandingEntry[]> {
    const orders = await this.missions.list({ incidentId, kind: "order", openOnly: true });
    const ordered = orders.flatMap((m) => (m.payload.kind === "order" ? [m.payload.unitId] : []));
    return [...new Set([...ordered, ...this.namedOnly(incidentId, ordered)])].map((id) => ({
      kind: "unit",
      fate: "ends",
      id,
      label: this.domain.findUnit(id)?.nom ?? id,
      means: [{ kind: "unit", id }],
    }));
  }

  /** Une unité nommée sans ordre n'a que sa posture pour dire qu'elle sert. */
  private namedOnly(incidentId: string, ordered: readonly string[]): string[] {
    const incident = this.domain.findIncident(incidentId);
    return incident ? unitsNamedOn(incident).filter((id) => !ordered.includes(id) && this.domain.findUnit(id)?.dispo === "deployed" && !this.heldElsewhere(id, incidentId)) : [];
  }

  private heldElsewhere(unitId: string, incidentId: string): boolean {
    return this.domain.incidentsNaming(unitId).some((id) => id !== incidentId);
  }

  /** L'opération est close : ses unités sont relevées, et redeviennent disponibles. */
  private async relieve(incidentId: string, by: ClosingActor): Promise<void> {
    const ordered = await this.missions.closeIncident(incidentId, CLOSED_REASON, by.username);
    for (const id of this.namedOnly(incidentId, ordered)) this.domain.updateUnit(id, { dispo: "ready" });
  }

  private readonly military = (unitId: string): boolean => this.domain.sideOf("unit", unitId) === "military";

  /** Le PC FAR se retire : ses unités quittent l'opération et sa fiche. Close, la fiche garde qui l'a servie. */
  private async retreat(incidentId: string, by: ClosingActor): Promise<void> {
    await this.missions.closeIncident(incidentId, RETREAT_REASON, by.username, this.military);
    const incident = this.domain.findIncident(incidentId);
    if (!incident || incident.st === "closed") return;
    for (const id of unitsNamedOn(incident).filter(this.military)) {
      const elsewhere = this.heldElsewhere(id, incidentId);
      this.domain.withdrawUnit(incidentId, id);
      if (elsewhere) this.domain.updateUnit(id, { dispo: "deployed" });
    }
  }
}
