import type { DomainService } from "@/modules/domain/domain.service";
import type { MeansViewService } from "@/modules/domain/means-view.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RosterService } from "@/modules/roster/application/roster.service";
import type { SharingPeople, SharingPerson, TrackedMeans } from "@/modules/tracking/ports/tracked-means.port";
import type { TrackedThing, TrackerTarget } from "@/modules/tracking/tracking.types";

// ============================================================================
// IRIS — le suivi lit les registres (ADR 0067) : unités et parcs du domaine,
// personnes et véhicules des listes nominatives, comptes de la station.
// ============================================================================

export class RegistryMeans implements TrackedMeans {
  constructor(
    private readonly domain: Pick<DomainService, "findUnit" | "findEquipment" | "sideOf" | "openIncidentsOf">,
    private readonly roster: Pick<RosterService, "person" | "vehicle">,
  ) {}

  find({ kind, id }: TrackerTarget): TrackedThing | undefined {
    if (kind === "unit") return this.ofUnit(id, (nom, ville) => ({ label: nom, detail: ville }));
    if (kind === "equipment") {
      const item = this.domain.findEquipment(id);
      return item && this.ofUnit(item.unitId, () => ({ label: item.desig, detail: item.cat }));
    }
    const p = kind === "personnel" ? this.roster.person(id) : undefined;
    const v = kind === "vehicle" ? this.roster.vehicle(id) : undefined;
    const card = p ?? v;
    if (!card) return undefined;
    return {
      ...(p ? { label: [p.grade, p.nom].filter(Boolean).join(" "), detail: p.fonction || p.spec } : { label: v!.plate, detail: v!.model }),
      holderKind: card.holderKind,
      holderId: card.holderId,
      holderName: card.holderName,
      side: this.domain.sideOf(card.holderKind, card.holderId) ?? "military",
      incidentId: card.engagement?.incidentId ?? null,
    };
  }

  private ofUnit(unitId: string, name: (nom: string, ville: string) => Pick<TrackedThing, "label" | "detail">): TrackedThing | undefined {
    const unit = this.domain.findUnit(unitId);
    if (!unit) return undefined;
    return {
      ...name(unit.nom, unit.ville),
      holderKind: "unit",
      holderId: unit.id,
      holderName: unit.nom,
      side: this.domain.sideOf("unit", unit.id) ?? "military",
      incidentId: this.domain.openIncidentsOf("unit", unit.id)[0] ?? null,
    };
  }
}

export class StationPeople implements SharingPeople {
  constructor(
    private readonly users: Pick<UsersService, "leadIdentity" | "resolveScope">,
    private readonly means: Pick<MeansViewService, "isCivil">,
  ) {}

  find(account: string): SharingPerson | undefined {
    const who = this.users.leadIdentity(account);
    if (!who) return undefined;
    const scope = this.users.resolveScope(who.matricule);
    const unit = who.roles.includes("resp_unit") ? scope?.unit : undefined;
    return {
      name: [who.grade, who.nom].filter(Boolean).join(" "),
      side: this.means.isCivil({ role: who.roles[0], scope }) ? "civil" : "military",
      target: unit ? { kind: "unit", id: unit } : null,
      incidentId: scope?.incident ?? null,
    };
  }
}
