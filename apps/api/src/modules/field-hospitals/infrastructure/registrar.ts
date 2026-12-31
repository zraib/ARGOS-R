// ============================================================================
// IRIS — un établissement qui a un hôpital de campagne ouvert ne se retire pas
//
// L'hôpital de campagne resterait rattaché à un établissement qui n'existe
// plus (ADR 0032) : on le replie d'abord. Le domaine ne connaît pas ce module ;
// c'est lui qui s'inscrit à la garde de retrait du domaine au démarrage.
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";

@Injectable()
export class FieldHospitalsRegistrar implements OnModuleInit {
  constructor(
    private readonly domain: DomainService,
    private readonly field: FieldHospitalsService,
  ) {}

  onModuleInit(): void {
    this.domain.registerRemovalGuard((kind, id) => {
      if (kind !== "hospital") return undefined;
      const open = this.field.network().filter((f) => f.hid === id).length;
      return open > 0 ? `${open} hôpita${open > 1 ? "ux" : "l"} de campagne ouvert${open > 1 ? "s" : ""} à replier` : undefined;
    });
    // Où il est, et comment il se nomme : sa région décide des incidents que son responsable voit.
    // Ses chiffres entrent dans ses comptes rendus, son nom et sa ville dans les listes de personnel et de véhicules.
    this.domain.registerFieldSource(() => this.field.facts());
    // Celui qui sert une opération y a sa place : son responsable la voit, et une suppression ne laisse pas de lien mort (ADR 0049).
    this.domain.registerServing((incidentId) => this.field.serving(incidentId));
    this.domain.registerIncidentCascade(async (incidentId) => this.field.forgetIncident(incidentId));
    // Les directeurs désignés des hôpitaux de campagne (ADR 0035) : la fiche
    // et la carte les lisent dans « qui tient quoi », avec les autres.
    this.domain.registerLeadSource(() => this.field.leads().map((f) => ({ kind: "field_hospital" as const, entityId: f.id, lead: f.lead })));
  }
}
