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
import { demoDataEnabled } from "@/common/demo-data";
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
 * Le tableau ORSEC sans démonstration : aucun nom, aucune décision, et des
 * compteurs à zéro que les écrans ne lisent pas — le bilan, les moyens et la
 * charge hospitalière viennent de leurs vraies sources (`/dashboard/stats`,
 * `/units`, `/hospitals`, `/shelters`, `/alert-level`).
 */
const EMPTY_ORSEC: OrsecBoard = {
  planLevel: 0,
  activatedAt: "",
  casualties: { dead: 0, injured: 0, missing: 0, rescued: 0 },
  units: { engaged: 0, available: 0 },
  personnel: { engaged: 0, available: 0 },
  vehicles: { engaged: 0, available: 0 },
  hospitalLoad: 0,
  sheltersActive: 0,
  org: [],
  decisions: [],
  duty: [],
};

/**
 * Catalogue des modules opérationnels (Phase 2) : inventaire, personnel, bons de
 * travail, triage, abris, dommages, ORSEC, plans, ICS, rapports, analytique.
 * Servi en un seul appel (`GET /catalog`) pour limiter les allers-retours ;
 * en production, chaque domaine aura sa propre table/endpoint.
 *
 * Les sections figées (mouvements, personnel, bons, triage, victimes,
 * dommages, ORSEC, plans, ICS, rapports) sont de la démonstration : vides
 * sans SEED_DEMO_DATA. Le parc d'équipement, les abris et l'analytique sont
 * ceux du domaine, réels dans les deux cas.
 */
@Injectable()
export class CatalogService {
  /** Le jeu de démonstration est-il servi (`SEED_DEMO_DATA`, lu au démarrage) ? */
  private readonly demo = demoDataEnabled();

  // Les abris sont désormais MUTABLES (pilotés par leur responsable) : on sert
  // la liste vivante de DomainService, plus le tableau figé du catalogue.
  constructor(private readonly domain: DomainService) {}

  all(): Catalog {
    const demo = this.demo;
    return {
      equipment: this.domain.listEquipment(),
      movements: demo ? MOVEMENTS : [],
      roster: demo ? ROSTER : [],
      workOrders: demo ? WORK_ORDERS : [],
      triageZones: demo ? TRIAGE_ZONES : [],
      triageFlow: demo ? TRIAGE_FLOW : { site: 0, evac: 0, hospital: 0 },
      victims: demo ? VICTIMS : [],
      shelters: this.domain.listShelters(),
      damage: demo ? DAMAGE : [],
      orsec: demo ? ORSEC_BOARD : EMPTY_ORSEC,
      plans: demo ? PLANS : [],
      ics: demo ? ICS_FORMS : [],
      reports: demo ? REPORTS : [],
      analytics: this.domain.computeAnalytics(),
    };
  }
}
