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
// ============================================================================

import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { MissionService } from "@/modules/missions/application/mission.service";

/** États d'une boucle qui attend encore quelque chose de son destinataire. */
const OPEN_STATES = new Set(["issued", "accepted", "in_progress"]);

@Injectable()
export class IncidentCascadeRegistrar implements OnModuleInit {
  private readonly logger = new Logger("MissionCascade");

  constructor(
    private readonly domain: DomainService,
    private readonly missions: MissionService,
  ) {}

  onModuleInit(): void {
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
}
