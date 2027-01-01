// ============================================================================
// IRIS — le registre des scénarios branché sur la station : comptes, moyens,
// territoire, postes ouverts, horloge (ADR 0100)
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import { freePlaces } from "@/modules/domain/morgue.rules";
import { PROVINCES_MA } from "@/modules/domain/provinces.data";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { MeansFact } from "@/modules/simulations/domain/trial";
import type { ScenariosClock, ScenariosDirectory, ScenariosEvents, ScenariosRegisters } from "@/modules/simulations/ports/scenarios.ports";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements ScenariosDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      return leadLabel(this.users.ownProfile(username));
    } catch {
      return username;
    }
  }
}

const RAD = Math.PI / 180;
function km(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Les moyens comptés par l'épreuve. Un hôpital qui n'a rien déclaré
 * (`reportedAt` absent) n'est pas disponible : ses zéros ne disent rien
 * (domain.types.ts). Les lits réservés pour des blessés en route sont pris
 * (ADR 0048). Une unité compte pour une si elle est prête.
 */
export class StationRegisters implements ScenariosRegisters {
  constructor(private readonly domain: Pick<DomainService, "listHospitals" | "listShelters" | "listUnits" | "listMorgues" | "listMortuaryRecords" | "regionOfEntity">) {}

  /** Places libres d'un site mortuaire : sa capacité moins les corps qu'il tient (règle du module morgue). */
  private freeMorguePlaces(site: Parameters<typeof freePlaces>[0]): number {
    return freePlaces(site, this.domain.listMortuaryRecords(site.id));
  }

  means(): MeansFact[] {
    const hospitals = this.domain.listHospitals().map((h): MeansFact => ({
      kind: "hospital",
      id: h.id,
      name: h.nom,
      town: h.ville,
      region: this.domain.regionOfEntity("hospital", h.id),
      free: Math.max(0, h.lits - h.occ - (h.reserved ?? 0)),
      total: h.lits,
      freeIntensive: Math.max(0, h.rea - h.reaOcc),
      counted: Boolean(h.reportedAt),
    }));
    const shelters = this.domain.listShelters().map((s): MeansFact => ({
      kind: "shelter",
      id: s.id,
      name: s.nom,
      town: s.ville,
      region: this.domain.regionOfEntity("shelter", s.id),
      free: Math.max(0, s.capacity - s.occupants),
      total: s.capacity,
      counted: true,
    }));
    const morgues = this.domain.listMorgues().map((m): MeansFact => ({
      kind: "morgue",
      id: m.id,
      name: m.nom,
      town: m.ville,
      region: m.region ?? this.domain.regionOfEntity("morgue", m.id),
      free: m.statut === "closed" ? 0 : Math.max(0, this.freeMorguePlaces(m)),
      total: m.capacity,
      counted: m.statut !== "closed",
    }));
    const units = this.domain.listUnits().map((u): MeansFact => ({
      kind: "unit",
      id: u.id,
      name: u.nom,
      town: u.ville,
      region: this.domain.regionOfEntity("unit", u.id),
      free: u.dispo === "ready" ? u.eff : 0,
      total: u.eff,
      counted: true,
    }));
    return [...hospitals, ...shelters, ...morgues, ...units];
  }

  placeAt(ll: readonly [number, number]): { province: string; region: string } | null {
    let best: { province: string; region: string } | null = null;
    let dist = Infinity;
    for (const p of PROVINCES_MA) {
      const d = km(ll, p.ll);
      if (d < dist) {
        dist = d;
        best = { province: p.v, region: p.region };
      }
    }
    return best;
  }

  regionOf(province: string): string | undefined {
    return PROVINCES_MA.find((p) => p.v === province)?.region;
  }
}

/** Les postes ouverts relisent le registre. */
export class RealtimeScenariosEvents implements ScenariosEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "scenarios" });
  }
}

export class SystemClock implements ScenariosClock {
  now(): Date {
    return new Date();
  }
}
