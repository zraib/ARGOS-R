import { Injectable } from "@nestjs/common";
import {
  DAMAGE,
  ICS_FORMS,
  MOVEMENTS,
  ORSEC_BOARD,
  PLANS,
  REPORTS,
  ROSTER,
  TRIAGE_FLOW,
  TRIAGE_ZONES,
  VICTIMS,
  WORK_ORDERS,
  type DamageRecord,
  type EquipItem,
  type IcsForm,
  type Movement,
  type OrsecBoard,
  type PersonRecord,
  type PlanRecord,
  type Report,
  type TriageFlow,
  type TriageZone,
  type Victim,
  type WorkOrder,
} from "@/modules/domain/catalog.data";
import type { Analytics } from "@/modules/domain/domain.analytics";
import type { Shelter } from "@/modules/domain/domain.types";
import { DomainService } from "@/modules/domain/domain.service";

/** Catalogue complet des modules opérationnels (`GET /catalog`). */
export interface Catalog {
  /** Parc d'équipement de toutes les unités. */
  equipment: EquipItem[];
  movements: Movement[];
  roster: PersonRecord[];
  workOrders: WorkOrder[];
  triageZones: TriageZone[];
  triageFlow: TriageFlow;
  victims: Victim[];
  /** Les abris vivants (pilotés par leur responsable), pas le tableau figé du catalogue. */
  shelters: Shelter[];
  damage: DamageRecord[];
  orsec: OrsecBoard;
  plans: PlanRecord[];
  ics: IcsForm[];
  reports: Report[];
  analytics: Analytics;
}

/**
 * Catalogue des modules opérationnels (Phase 2) : inventaire, personnel, bons de
 * travail, triage, abris, dommages, ORSEC, plans, ICS, rapports, analytique.
 * Servi en un seul appel (`GET /catalog`) pour limiter les allers-retours ;
 * en production, chaque domaine aura sa propre table/endpoint.
 */
@Injectable()
export class CatalogService {
  // Les abris sont désormais MUTABLES (pilotés par leur responsable) : on sert
  // la liste vivante de DomainService, plus le tableau figé du catalogue.
  constructor(private readonly domain: DomainService) {}

  all(): Catalog {
    return {
      equipment: this.domain.listEquipment(),
      movements: MOVEMENTS,
      roster: ROSTER,
      workOrders: WORK_ORDERS,
      triageZones: TRIAGE_ZONES,
      triageFlow: TRIAGE_FLOW,
      victims: VICTIMS,
      shelters: this.domain.listShelters(),
      damage: DAMAGE,
      orsec: ORSEC_BOARD,
      plans: PLANS,
      ics: ICS_FORMS,
      reports: REPORTS,
      analytics: this.domain.computeAnalytics(),
    };
  }
}
