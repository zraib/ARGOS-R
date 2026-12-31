// ============================================================================
// IRIS — adaptateurs des hôpitaux de campagne vers le reste de l'API
// ============================================================================
import type { DomainService } from "@/modules/domain/domain.service";
import type { MeansNotices } from "@/modules/domain/means-notices";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { FieldClock, FieldDirectory, FieldEvents, FieldParent, FieldParents } from "@/modules/field-hospitals/ports/field-hospitals.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements FieldDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      const p = this.users.ownProfile(username);
      return leadLabel(p);
    } catch {
      // Compte absent du registre (jeton de développement) : le matricule.
      return username;
    }
  }
}

/**
 * Les établissements tenus par le domaine. Un établissement militaire (réseau
 * `mil…`) propose un hôpital de campagne militaire, les autres un civil ; un
 * établissement sans réseau connu compte pour civil, comme sur la carte.
 */
export class DomainParents implements FieldParents {
  constructor(private readonly domain: Pick<DomainService, "findHospital">) {}

  find(hid: string): FieldParent | undefined {
    const h = this.domain.findHospital(hid);
    if (!h) return undefined;
    return { id: h.id, name: h.nom, fieldKind: h.kind?.startsWith("mil") ? "mil_field" : "civ_field", ll: h.ll };
  }
}

/** Un événement temps réel : les postes relisent le réseau, et la fiche de l'établissement s'ils l'ont ouverte. */
export class RealtimeFieldEvents implements FieldEvents {
  constructor(
    private readonly notices: Pick<MeansNotices, "served">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(hospitalIds: string[]): void {
    this.realtime?.emit({ kind: "fieldHospitals", hospitalIds });
  }

  served(field: { id: string; name: string }, before: string | undefined, after: string | undefined, by: string): void {
    this.notices.served({ kind: "field_hospital", ...field }, before, after, by);
  }
}

export class SystemClock implements FieldClock {
  now(): Date {
    return new Date();
  }
}
