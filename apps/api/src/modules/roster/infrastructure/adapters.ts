// ============================================================================
// IRIS — adaptateurs de la liste nominative et du parc de véhicules vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { HolderKind } from "@/modules/roster/domain/roster";
import type { RosterClock, RosterDirectory, RosterEvents, RosterHolder, RosterHolders } from "@/modules/roster/ports/roster.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements RosterDirectory {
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

/** Les entités tenues par le domaine : unités, hôpitaux, hôpitaux de campagne, abris, sites mortuaires. */
export class DomainHolders implements RosterHolders {
  constructor(
    private readonly domain: Pick<DomainService, "findUnit" | "listUnits" | "findHospital" | "listHospitals" | "findField" | "listFields" | "findShelter" | "listShelters" | "findMorgue" | "listMorgues">,
  ) {}

  find(kind: HolderKind, id: string): RosterHolder | undefined {
    switch (kind) {
      case "unit": {
        const u = this.domain.findUnit(id);
        return u && { kind, id: u.id, name: u.nom, declared: u.eff, city: u.ville };
      }
      case "hospital": {
        const h = this.domain.findHospital(id);
        return h && { kind, id: h.id, name: h.nom, declared: h.staff, city: h.ville };
      }
      case "field_hospital": {
        // Aucun effectif déclaré sur la fiche d'un hôpital de campagne : sa liste nominative le dit.
        const f = this.domain.findField(id);
        return f && { kind, id: f.id, name: f.nom, declared: 0, city: f.ville };
      }
      case "shelter": {
        const s = this.domain.findShelter(id);
        return s && { kind, id: s.id, name: s.nom, declared: s.staff, city: s.ville };
      }
      case "morgue": {
        const m = this.domain.findMorgue(id);
        return m && { kind, id: m.id, name: m.nom, declared: m.staff, city: m.ville };
      }
    }
  }

  list(kind?: HolderKind): RosterHolder[] {
    const out: RosterHolder[] = [];
    if (!kind || kind === "unit") for (const u of this.domain.listUnits()) out.push({ kind: "unit", id: u.id, name: u.nom, declared: u.eff, city: u.ville });
    if (!kind || kind === "hospital") for (const h of this.domain.listHospitals()) out.push({ kind: "hospital", id: h.id, name: h.nom, declared: h.staff, city: h.ville });
    if (!kind || kind === "field_hospital") for (const f of this.domain.listFields()) out.push({ kind: "field_hospital", id: f.id, name: f.nom, declared: 0, city: f.ville });
    if (!kind || kind === "shelter") for (const s of this.domain.listShelters()) out.push({ kind: "shelter", id: s.id, name: s.nom, declared: s.staff, city: s.ville });
    if (!kind || kind === "morgue") for (const m of this.domain.listMorgues()) out.push({ kind: "morgue", id: m.id, name: m.nom, declared: m.staff, city: m.ville });
    return out;
  }
}

/** Un événement temps réel : les postes qui montrent ces entités relisent leur liste et leur parc. */
export class RealtimeRosterEvents implements RosterEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(holderIds: string[]): void {
    this.realtime?.emit({ kind: "roster", holderIds });
  }
}

export class SystemClock implements RosterClock {
  now(): Date {
    return new Date();
  }
}
