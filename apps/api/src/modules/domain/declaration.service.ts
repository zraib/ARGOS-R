import { Injectable } from "@nestjs/common";
import { CommandService } from "@/modules/domain/command.service";
import { farActive } from "@/modules/domain/command.rules";
import { CommsService } from "@/modules/domain/comms.service";
import { DeploymentService } from "@/modules/domain/deployment.service";
import { DomainService } from "@/modules/domain/domain.service";
import type { Incident } from "@/modules/domain/domain.types";
import { LeadsService } from "@/modules/domain/leads.service";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { Assignments } from "@/shared/responsibilities";
import { REGIONAL_ROLES, isDeployableRole, isFarRole } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";

// ============================================================================
// IRIS — ce qui se passe quand un incident s'ouvre
//
// Un incident naît de deux façons : déclaré, ou d'un signalement confirmé. Les
// suites sont les mêmes et tiennent ici : celui qui l'ouvre le garde sous les
// yeux, le canal de coordination naît avec lui, les autorités et les
// responsables de la région sont prévenus, et le COIA — lui seul active un PC
// FAR.
// ============================================================================

export type NewIncident = Omit<Incident, "id" | "time" | "command" | "closure" | "shares">;

export interface Declarant {
  username: string;
  role: Role;
  scope?: Assignments;
}

@Injectable()
export class DeclarationService {
  constructor(
    private readonly domain: DomainService,
    private readonly deployment: DeploymentService,
    private readonly command: CommandService,
    private readonly comms: CommsService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    private readonly leads: LeadsService,
  ) {}

  open(input: NewIncident, by: Declarant): Incident {
    const inc = this.domain.createIncident(input);
    this.keepInSight(inc, by);
    // Tout incident naît avec son canal de coordination (ADR 0007, P1-a), sous le
    // TITRE de l'opération : c'est sous ce nom que l'état-major la désigne à l'oral.
    this.comms.channelForIncident(inc.id, inc.titre);
    this.warn(inc, by.username);
    return this.domain.findIncident(inc.id) ?? inc;
  }

  /**
   * Un officier dont la portée est UNE opération perdrait de vue celle qu'il
   * ouvre : libre, il y est déployé ; déjà au PC FAR d'une autre, son PC FAR la
   * conduit aussi.
   */
  private keepInSight(inc: Incident, by: Declarant): void {
    if (!isDeployableRole(by.role) || !this.users.hasRole(by.username, by.role)) return;
    const served = by.scope?.incident ? this.domain.findIncident(by.scope.incident) : undefined;
    if (served && isFarRole(by.role) && farActive(served) && served.st !== "closed" && !served.archived) {
      this.command.takeOn(inc, served.id, by);
      return;
    }
    if (served && served.st !== "closed" && !served.archived) return;
    this.deployment.deploy(inc.id, by.username, by.username);
  }

  /**
   * Le COIA est prévenu de TOUTE déclaration. Avec lui, la Place d'Armes, le
   * Wali et le PC opérationnel de la région, puis les responsables dont
   * l'établissement y est : l'alerte est adressée, pas diffusée, et porte le
   * point de l'incident pour que leur carte s'y centre.
   */
  private warn(inc: Incident, by: string): void {
    const autorites = [...this.users.listByRole("coia"), ...this.users.listByRegion(inc.region, REGIONAL_ROLES)].map((u) => u.matricule);
    // Les responsables désignés (ADR 0035) comptent comme les comptes rattachés.
    const responsables = [...this.leads.responsibles("superadmin"), ...this.users.listResponsibles()]
      .filter((r): r is typeof r & { kind: Exclude<typeof r.kind, "incident"> } => r.kind !== "incident")
      .filter((r) => this.domain.regionOfEntity(r.kind, r.entityId) === inc.region)
      .map((r) => r.matricule);
    const to = [...new Set([...autorites, ...responsables].map((m) => m.toLowerCase()))].filter((m) => m !== by.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, { kind: "incident_declared", incidentId: inc.id, titre: inc.titre, region: inc.region, ll: inc.ll, sev: inc.sev, type: inc.type });
  }
}
