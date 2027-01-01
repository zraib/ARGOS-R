// ============================================================================
// IRIS — l'anticipation branchée sur la station : provinces, registres,
// relevés de capacité, comptes prévenus, horloge
// ============================================================================

import type { CapacityHistoryService } from "@/modules/capacity-history/application/capacity-history.service";
import type { DomainService } from "@/modules/domain/domain.service";
import { PROVINCES_MA } from "@/modules/domain/provinces.data";
import type { UsersService } from "@/modules/iam/users.service";
import type { PlansService } from "@/modules/plans/application/plans.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { HAZARDS, type HazardKind } from "@/modules/anticipation/domain/hazards";
import type { PlanFact } from "@/modules/anticipation/domain/readiness";
import type { LoadPoint } from "@/modules/anticipation/domain/projection";
import type { ProvincePoint } from "@/modules/anticipation/domain/territory";
import { restoreVigil, type VigilState, type Warning } from "@/modules/anticipation/domain/vigil";
import type { CapacityReadings, OperationFact, ProjectedKey, Registers, SiteFact, Territory, VigilAlerts, VigilClock, VigilStore } from "@/modules/anticipation/ports/anticipation.ports";
import { REGIONAL_ROLES } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";

export const PROVINCES: readonly ProvincePoint[] = PROVINCES_MA.map((p) => ({ name: p.v, region: p.region, ll: p.ll }));

export class StationTerritory implements Territory {
  provinces(): readonly ProvincePoint[] {
    return PROVINCES;
  }
}

export class StationRegisters implements Registers {
  constructor(
    private readonly domain: Pick<DomainService, "listHospitals" | "listShelters" | "listUnits" | "listIncidents" | "regionOfEntity">,
    private readonly register: Pick<PlansService, "facts">,
  ) {}

  sites(): SiteFact[] {
    const hospitals = this.domain.listHospitals().map((h): SiteFact => ({
      kind: "hospital", id: h.id, name: h.nom, town: h.ville, region: this.domain.regionOfEntity("hospital", h.id), ll: h.ll,
      total: h.lits, free: Math.max(0, h.lits - h.occ), counted: !!h.reportedAt,
    }));
    const shelters = this.domain.listShelters().map((s): SiteFact => ({
      kind: "shelter", id: s.id, name: s.nom, town: s.ville, region: this.domain.regionOfEntity("shelter", s.id), ll: s.ll,
      total: s.capacity, free: Math.max(0, s.capacity - s.occupants), counted: true,
    }));
    const units = this.domain.listUnits().map((u): SiteFact => ({
      kind: "unit", id: u.id, name: u.nom, town: u.ville, region: this.domain.regionOfEntity("unit", u.id), ll: u.ll,
      total: u.eff, free: u.dispo === "ready" ? u.eff : 0, counted: u.dispo === "ready",
    }));
    return [...hospitals, ...shelters, ...units];
  }

  plans(): readonly PlanFact[] {
    const watched = new Set<string>(HAZARDS);
    return this.register.facts().map((p) => ({ ...p, hazards: p.hazards.filter((h): h is HazardKind => watched.has(h)) }));
  }

  operations(): OperationFact[] {
    return this.domain.listIncidents().filter((i) => i.st !== "closed" && !i.archived).map((i) => ({ id: i.id, title: i.titre, ll: i.ll }));
  }
}

export class HistoryReadings implements CapacityReadings {
  constructor(private readonly history: Pick<CapacityHistoryService, "view">) {}

  of(key: ProjectedKey, hours: number, civil: boolean): LoadPoint[] {
    return this.history.view(hours, (k) => k === key, civil).readings.flatMap((r) => {
      const load = r[key];
      return load ? [{ at: r.at, total: load.total, used: load.used }] : [];
    });
  }
}

const STATE = "anticipation";

export class SnapshotVigilStore implements VigilStore {
  load(): VigilState {
    return restoreVigil(loadDevState<unknown>(STATE, null));
  }

  save(state: VigilState): void {
    saveDevState(STATE, state);
  }
}

/** Ceux qui suivent tout le pays : les mêmes que pour une déclaration d'incident. */
const NATIONAL: readonly Role[] = ["coia", "strategic", "interieur"];

/**
 * Une montée en orange ou en rouge est adressée à ceux qui suivent le pays, et
 * à la Place d'Armes, au Wali et au PC opérationnel de la région : une alerte
 * par région, avec tous les aléas qui y montent au même passage.
 */
export class AccountVigilAlerts implements VigilAlerts {
  constructor(
    private readonly users: Pick<UsersService, "listByRole" | "listByRegion">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  warn(warnings: readonly Warning[]): void {
    const national = NATIONAL.flatMap((r) => this.users.listByRole(r));
    for (const region of new Set(warnings.map((w) => w.region))) {
      const own = warnings.filter((w) => w.region === region).sort((a, b) => b.level - a.level || a.peak.from.localeCompare(b.peak.from));
      const to = [...new Set([...national, ...this.users.listByRegion(region, REGIONAL_ROLES)].map((u) => u.matricule.toLowerCase()))];
      if (to.length === 0) continue;
      this.notices.push(to, {
        kind: "watch",
        region,
        level: own[0].level,
        hazards: own.map((w) => ({ hazard: w.hazard, level: w.level, date: w.peak.from, province: w.peak.province })),
      });
    }
  }

  changed(): void {
    this.realtime?.emit({ kind: "anticipation" });
  }
}

export class SystemVigilClock implements VigilClock {
  now(): Date {
    return new Date();
  }

  every(ms: number, fn: () => void): () => void {
    const t = setInterval(fn, ms);
    // La ronde ne retient pas le processus (arrêt, fin des tests).
    t.unref?.();
    return () => clearInterval(t);
  }
}
