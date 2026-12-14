import { Injectable } from "@nestjs/common";
import {
  DAMAGE,
  ICS_FORMS,
  MOVEMENTS,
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
import type { Permission } from "@/shared/permissions";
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
  plans: PlanRecord[];
  ics: IcsForm[];
  reports: Report[];
  analytics: Analytics;
}

/** Analytique d'un compte qui ne peut pas la lire : aucune série, aucun indicateur. */
const EMPTY_ANALYTICS: Analytics = {
  kpis: { avgResponse: null, evacAdmit: null, closedRate: null, util: null },
  responseTimes: null,
  incidentTrend: [],
  resourceUtil: [],
  hospitalSat: [],
  triageOutcomes: null,
};

/**
 * Section du catalogue → permission de lecture du module qui l'affiche. Le
 * tableau de bord général (`dashboard:view`) les ouvre toutes.
 */
export const CATALOG_SECTION_PERMISSION = {
  equipment: "equipment:view",
  movements: "equipment:view",
  roster: "personnel:view",
  workOrders: "workorders:view",
  triageZones: "triage:view",
  triageFlow: "triage:view",
  victims: "triage:view",
  shelters: "shelters:view",
  damage: "damage:view",
  plans: "plans:view",
  ics: "ics:view",
  reports: "reports:view",
  analytics: "analytics:view",
} as const satisfies Record<keyof Catalog, Permission>;

/**
 * Catalogue des modules opérationnels (Phase 2) : inventaire, personnel, bons de
 * travail, triage, abris, dommages, plans, ICS, rapports, analytique. Le
 * tableau ORSEC a son module (`modules/orsec`).
 * Servi en un seul appel (`GET /catalog`) pour limiter les allers-retours ;
 * en production, chaque domaine aura sa propre table/endpoint.
 *
 * Les sections figées (mouvements, personnel, bons, triage, victimes,
 * dommages, plans, ICS, rapports) sont de la démonstration : vides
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

  /**
   * Le catalogue tel qu'un compte peut le lire : chaque section n'est servie
   * qu'à qui détient la permission de son module (ou le tableau de bord
   * général, synthèse nationale qui les lit toutes). Une section fermée garde
   * sa forme, vide — le contrat ne change pas selon le rôle.
   */
  forReader(holds: (permission: Permission) => boolean): Catalog {
    const tout = holds("dashboard:view");
    const ouvert = (section: keyof Catalog) => tout || holds(CATALOG_SECTION_PERMISSION[section]);
    const plein = this.all();
    return {
      equipment: ouvert("equipment") ? plein.equipment : [],
      movements: ouvert("movements") ? plein.movements : [],
      roster: ouvert("roster") ? plein.roster : [],
      workOrders: ouvert("workOrders") ? plein.workOrders : [],
      triageZones: ouvert("triageZones") ? plein.triageZones : [],
      triageFlow: ouvert("triageFlow") ? plein.triageFlow : { site: 0, evac: 0, hospital: 0 },
      victims: ouvert("victims") ? plein.victims : [],
      shelters: ouvert("shelters") ? plein.shelters : [],
      damage: ouvert("damage") ? plein.damage : [],
      plans: ouvert("plans") ? plein.plans : [],
      ics: ouvert("ics") ? plein.ics : [],
      reports: ouvert("reports") ? plein.reports : [],
      analytics: ouvert("analytics") ? plein.analytics : EMPTY_ANALYTICS,
    };
  }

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
      plans: demo ? PLANS : [],
      ics: demo ? ICS_FORMS : [],
      reports: demo ? REPORTS : [],
      analytics: this.domain.computeAnalytics(),
    };
  }
}
