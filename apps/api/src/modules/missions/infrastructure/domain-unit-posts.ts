import { Injectable } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import type { UnitPosts } from "@/modules/missions/ports/unit-posts.port";
import { isRequested, sideOfCorps } from "@/shared/sides";

/** Les unités telles que le domaine les tient : leur corps dit si un ordre les oblige. */
@Injectable()
export class DomainUnitPosts implements UnitPosts {
  constructor(private readonly domain: DomainService) {}

  isBound(unitId: string): boolean {
    const corps = this.domain.findUnit(unitId)?.corps;
    return sideOfCorps(corps) === "military" && !isRequested(corps);
  }

  nameOf(unitId: string): string {
    return this.domain.findUnit(unitId)?.nom ?? unitId;
  }

  authorityOf(unitId: string): string {
    return sideOfCorps(this.domain.findUnit(unitId)?.corps) === "civil" ? "pco_operations" : "far_chef";
  }

  namedOn(unitId: string): string[] {
    return this.domain.incidentsNaming(unitId);
  }

  withdraw(unitId: string, incidentId: string): void {
    this.domain.withdrawUnit(incidentId, unitId);
  }
}
