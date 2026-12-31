// ============================================================================
// IRIS — ceux qu'un changement du terrain concerne, sur une opération
//
// Un barrage fermé, un nuage de chlore : le PC tactique, le PC FAR qui conduit,
// le PC opérationnel de la région, et les responsables de ce qui y est engagé,
// dont les véhicules, les blessés et les familles passent par là.
// ============================================================================

import { farBase } from "@/modules/domain/command.rules";
import type { DomainService } from "@/modules/domain/domain.service";
import type { Incident } from "@/modules/domain/domain.types";
import type { UsersService } from "@/modules/iam/users.service";
import type { Role } from "@/shared/permissions";
import { FAR_ROLES, PCT_ROLES, RESPONSIBILITY_KINDS } from "@/shared/responsibilities";

type Seats = Pick<UsersService, "listDeployedOn">;

/** Un parc de matériel n'est pas sur le terrain. */
const ON_THE_GROUND = RESPONSIBILITY_KINDS.filter((k) => k !== "equipment");

const seated = (users: Seats, incidentId: string, roles: readonly Role[]): string[] =>
  users.listDeployedOn(incidentId).filter((u) => u.roles.some((r) => roles.includes(r as Role))).map((u) => u.matricule);

/** Ceux qui tiennent l'une de ces fonctions au PC tactique ou au PC FAR de l'opération. */
export function seatedOn(users: Seats, inc: Incident, roles: readonly Role[]): string[] {
  const on = (seats: readonly Role[]) => seats.filter((r) => roles.includes(r));
  return [...seated(users, inc.id, on(PCT_ROLES)), ...seated(users, farBase(inc), on(FAR_ROLES))];
}

/** Les quatre fonctions du PC tactique installé sur l'opération. */
export function tacticalOn(users: Seats, incidentId: string): string[] {
  return seated(users, incidentId, PCT_ROLES);
}

/** Tous ceux que le changement concerne ; `civil` dit lesquels, au PC opérationnel. */
export function everyoneOn(
  domain: Pick<DomainService, "entitiesOnIncident">,
  users: Seats & Pick<UsersService, "listByRegion" | "holdersOf">,
  inc: Incident,
  civil: readonly Role[],
): string[] {
  return [
    ...tacticalOn(users, inc.id),
    ...seated(users, farBase(inc), FAR_ROLES),
    ...users.listByRegion(inc.region, civil).map((u) => u.matricule),
    ...domain.entitiesOnIncident(inc.id).flatMap((id) => ON_THE_GROUND.flatMap((k) => users.holdersOf(k, id))),
  ];
}
