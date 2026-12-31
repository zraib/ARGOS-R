import { shelterForReader } from "@/modules/domain/incident-reach";
import { Injectable } from "@nestjs/common";
import {
  REPORTS,
  WORK_ORDERS,
  type EquipItem,
  type Report,
  type WorkOrder,
} from "@/modules/domain/catalog.data";
import { demoDataEnabled } from "@/common/demo-data";
import type { Shelter } from "@/modules/domain/domain.types";
import type { Permission } from "@/shared/permissions";
import type { MeansKind } from "@/shared/sides";
import { DomainService } from "@/modules/domain/domain.service";

/** Catalogue complet des modules opérationnels (`GET /catalog`). */
export interface Catalog {
  /** Parc d'équipement de toutes les unités. */
  equipment: EquipItem[];
  workOrders: WorkOrder[];
  /** Les abris vivants (pilotés par leur responsable), pas le tableau figé du catalogue. */
  shelters: Shelter[];
  reports: Report[];
}

/**
 * Section du catalogue → permission de lecture du module qui l'affiche. Le
 * tableau de bord général (`dashboard:view`) les ouvre toutes.
 */
export const CATALOG_SECTION_PERMISSION = {
  equipment: "equipment:view",
  workOrders: "workorders:view",
  shelters: "shelters:view",
  reports: "reports:view",
} as const satisfies Record<keyof Catalog, Permission>;

/**
 * Catalogue des modules opérationnels (Phase 2) : inventaire, bons de travail,
 * abris, rapports. Le tableau ORSEC (`modules/orsec`), le relevé des
 * dommages (`modules/damage`), le registre des plans (`modules/plans`), le
 * triage (`modules/triage`), les formulaires ICS (`modules/ics`),
 * l'analytique (`modules/analytics`), la file du répartiteur
 * (`modules/dispatch`), le journal des mouvements de stock
 * (`modules/inventory`) et la liste nominative et le parc de véhicules des
 * unités (`modules/roster`) ont leur module.
 * Servi en un seul appel (`GET /catalog`) pour limiter les allers-retours ;
 * en production, chaque domaine aura sa propre table/endpoint.
 *
 * Les sections figées (bons, rapports) sont de
 * la démonstration : vides sans SEED_DEMO_DATA. Le parc d'équipement et les
 * abris sont ceux du domaine, réels dans les deux cas.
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
  forReader(holds: (permission: Permission) => boolean, reach?: (incidentId: string) => boolean, sees: (kind: MeansKind, id: string) => boolean = () => true): Catalog {
    const tout = holds("dashboard:view");
    const ouvert = (section: keyof Catalog) => tout || holds(CATALOG_SECTION_PERMISSION[section]);
    const plein = this.all();
    // Un compte civil ne lit ni les abris ni les parcs militaires (ADR 0041) ;
    // l'incident d'un abri rattaché hors de la portée du lecteur se tait (ADR 0036).
    const vus = plein.shelters.filter((s) => sees("shelter", s.id));
    const abris = reach ? vus.map((s) => shelterForReader(s, reach)) : vus;
    return {
      equipment: ouvert("equipment") ? plein.equipment.filter((e) => sees("unit", e.unitId)) : [],
      workOrders: ouvert("workOrders") ? plein.workOrders : [],
      shelters: ouvert("shelters") ? abris : [],
      reports: ouvert("reports") ? plein.reports : [],
    };
  }

  all(): Catalog {
    const demo = this.demo;
    return {
      equipment: this.domain.listEquipment(),
      workOrders: demo ? WORK_ORDERS : [],
      shelters: this.domain.listShelters(),
      reports: demo ? REPORTS : [],
    };
  }
}
