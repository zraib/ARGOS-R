// ============================================================================
// ARGOS — adaptateur d'événements ACTIF : la boucle devient visible
//
// Remplace le publieur passif du lot S1. C'est la SEULE pièce qui relie les
// missions au reste de la plateforme, et elle vit dans l'infrastructure —
// couche la plus externe. Le service et le domaine ne savent toujours rien
// du fil d'événements, des canaux ni des unités.
//
// Trois effets, tous secondaires au sens strict : la mission est déjà
// persistée quand ils se produisent.
//   1. une ligne dans le FIL d'événements du poste de commandement ;
//   2. une ligne d'IRIS dans les canaux de l'incident : le militaire, ou le
//      commun quand l'ordre ne concerne qu'un moyen civil (ADR 0052) ;
//   3. la POSTURE de l'unité, dérivée des jalons (fin de la double saisie).
//
// Robustesse : `publish` n'échoue jamais. Un incident de diffusion ne doit pas
// faire échouer une transition déjà enregistrée.
// ============================================================================

import { Injectable, Logger, Optional } from "@nestjs/common";
import { CommsService } from "@/modules/comms/application/comms.service";
import { DomainService } from "@/modules/domain/domain.service";
import type { FeedTint } from "@/modules/domain/domain.types";
import { meansOf } from "@/modules/missions/application/mission-means";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import type { MissionMilestoneKey } from "@/modules/missions/domain/mission";
import type { MissionEvent, MissionEventPublisher } from "@/modules/missions/ports/mission-events.port";

/** Libellé lisible de la transition, pour le fil et le canal. */
const LABEL: Record<MissionEvent["type"], string> = {
  "mission.issued": "ORDRE ÉMIS",
  "mission.accepted": "ACCUSÉ RÉCEPTION",
  "mission.declined": "REFUSÉE",
  "mission.milestone": "JALON",
  "mission.impeded": "EMPÊCHEMENT",
  "mission.maintained": "ORDRE MAINTENU",
  "mission.arrived": "ARRIVÉE CONFIRMÉE",
  "mission.completed": "TERMINÉE",
  "mission.cancelled": "ANNULÉE",
};

/** Un jalon se dit en toutes lettres : le fil se lit, il ne se décode pas. */
const MILESTONE: Record<MissionMilestoneKey, string> = { en_route: "EN ROUTE", on_site: "SUR ZONE", handover: "RELÈVE" };

/** Couleur de pastille du fil, alignée sur la gravité de la transition. */
const TINT: Record<MissionEvent["type"], FeedTint> = {
  "mission.issued": "bg-or-500",
  "mission.accepted": "bg-green-500",
  "mission.declined": "bg-danger-500",
  "mission.milestone": "bg-blue-500",
  "mission.impeded": "bg-danger-500",
  "mission.maintained": "bg-or-500",
  "mission.arrived": "bg-green-500",
  "mission.completed": "bg-green-500",
  "mission.cancelled": "bg-danger-500",
};

@Injectable()
export class OperationalMissionEventPublisher implements MissionEventPublisher {
  private readonly logger = new Logger("MissionEvents");

  constructor(
    private readonly domain: DomainService,
    private readonly comms: CommsService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  async publish(event: MissionEvent): Promise<void> {
    try {
      const { mission } = event;
      const last = mission.milestones[mission.milestones.length - 1];
      const label = event.type === "mission.milestone" && last ? MILESTONE[last.key] : LABEL[event.type];
      const block = mission.impediments?.at(-1);
      const said = event.type === "mission.impeded" ? block?.reason : event.type === "mission.maintained" ? block?.decision?.note : mission.reason;
      const reason = said ? ` — ${said}` : "";
      const heard = event.radio ? " · par radio" : "";
      const txt = `${mission.id} · ${label}${heard} — ${mission.label}${reason}`;

      const about = meansOf(mission);
      this.domain.pushFeed(txt, TINT[event.type], mission.incidentId, about);
      this.comms.report(mission.incidentId, txt, about && this.domain.sideOf(about.kind, about.id) === "civil" ? "joint" : "military");
      this.syncUnitPosture(event);
      this.realtime?.emit({ kind: "missions" });
    } catch (e) {
      // La diffusion ne fait jamais échouer le métier — mais elle se signale.
      this.logger.warn(`Diffusion de ${event.type} impossible : ${(e as Error).message}`);
    }
  }

  /**
   * Posture de l'unité dérivée des jalons.
   *
   * Avant, un responsable devait passer son unité en « déployée » à la main
   * alors qu'il venait de déclarer « en route » : deux saisies pour un seul
   * fait. La posture suit désormais la boucle. Elle reste modifiable
   * manuellement — le terrain prime sur le modèle — mais un jalon la réaligne.
   */
  private syncUnitPosture(event: MissionEvent): void {
    const { mission } = event;
    if (mission.payload.kind !== "order") return;
    const unitId = mission.payload.unitId;
    if (!unitId) return;

    const dispo =
      event.type === "mission.milestone" || event.type === "mission.arrived" ? "deployed" :
      // Un ordre reçu met en alerte, avant même l'accusé de réception : l'unité n'est plus à prendre (ADR 0074).
      event.type === "mission.issued" || event.type === "mission.accepted" ? "standby" :
      event.type === "mission.completed" || event.type === "mission.declined" || event.type === "mission.cancelled"
        ? "ready"
        : null;
    if (dispo) this.domain.updateUnit(unitId, { dispo });
  }
}
