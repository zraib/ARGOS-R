import { Injectable } from "@nestjs/common";
import { farActive } from "@/modules/domain/command.rules";
import { DomainService } from "@/modules/domain/domain.service";
import { UsersService } from "@/modules/iam/users.service";
import type { UnitPosts } from "@/modules/missions/ports/unit-posts.port";
import { isRequested, sideOfCorps } from "@/shared/sides";

/** Les unités telles que le domaine les tient : leur corps dit si un ordre les oblige. */
@Injectable()
export class DomainUnitPosts implements UnitPosts {
  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
  ) {}

  isBound(unitId: string): boolean {
    const corps = this.domain.findUnit(unitId)?.corps;
    return sideOfCorps(corps) === "military" && !isRequested(corps);
  }

  answers(unitId: string): boolean {
    return this.users.answers("unit", unitId);
  }

  nameOf(unitId: string): string {
    return this.domain.findUnit(unitId)?.nom ?? unitId;
  }

  authorityOf(unitId: string, incidentId: string): string {
    if (sideOfCorps(this.domain.findUnit(unitId)?.corps) === "civil") return "pco_operations";
    const inc = this.domain.findIncident(incidentId);
    return inc && farActive(inc) ? "far_chef" : "place_arme";
  }

  namedOn(unitId: string): string[] {
    return this.domain.incidentsNaming(unitId);
  }

  withdraw(unitId: string, incidentId: string): void {
    this.domain.withdrawUnit(incidentId, unitId);
  }
}
