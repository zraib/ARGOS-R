// ============================================================================
// ARGOS — adaptateur de persistance : mémoire (+ instantané disque en dev)
//
// Implémente `MissionRepository`. Module de BAS niveau : il dépend de
// l'abstraction définie par le métier, jamais l'inverse. Le service ne connaît
// pas ce fichier et ne l'importe nulle part.
//
// Les ordres du jeu de démonstration viennent de `demo-orders.registrar.ts`
// (ADR 0080) ; sans démonstration, ce qui en reste s'efface à la lecture.
// ============================================================================

import { Injectable } from "@nestjs/common";
import { demoDataEnabled, noteDemoRemoval } from "@/common/demo-data";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { LEGACY_ROLE_MAP } from "@/shared/permissions";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { MissionQuery, MissionRepository } from "@/modules/missions/ports/mission-repository.port";

const OPEN_STATES = new Set(["issued", "accepted", "in_progress"]);

@Injectable()
export class InMemoryMissionRepository implements MissionRepository {
  private missions: MissionSnapshot[];

  constructor() {
    // Une boucle ouverte sous un ancien rôle suit la cellule qui le remplace
    // (ADR 0040) : sans cette reprise, plus personne ne pourrait la clore.
    const reprise = (party: MissionSnapshot["from"]) => ({ ...party, role: LEGACY_ROLE_MAP[party.role] ?? party.role });
    const stored = loadDevState<MissionSnapshot[]>("missions", []);
    const kept = demoDataEnabled() ? stored : stored.filter((m) => m.seeded !== true);
    this.missions = kept.map((m) => ({ ...m, from: reprise(m.from), to: reprise(m.to) }));
    if (kept.length < stored.length) {
      const removed = stored.length - kept.length;
      noteDemoRemoval([`${removed} ordre${removed > 1 ? "s" : ""}`]);
      this.persist();
    }
  }

  async findById(id: string): Promise<MissionSnapshot | null> {
    return this.missions.find((m) => m.id === id) ?? null;
  }

  async findAll(query: MissionQuery = {}): Promise<MissionSnapshot[]> {
    return this.missions
      .filter((m) => {
        if (query.incidentId && m.incidentId !== query.incidentId) return false;
        if (query.kind && m.kind !== query.kind) return false;
        if (query.state && m.state !== query.state) return false;
        if (query.toEntity && m.to.entity !== query.toEntity) return false;
        if (query.fromEntity && m.from.entity !== query.fromEntity) return false;
        if (query.toRole && m.to.role !== query.toRole) return false;
        if (query.openOnly && !OPEN_STATES.has(m.state)) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async lastSequence(): Promise<number> {
    return this.missions.reduce((max, m) => {
      const n = Number.parseInt(m.id.replace(/^M-/, ""), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
  }

  async save(mission: MissionSnapshot): Promise<void> {
    const i = this.missions.findIndex((m) => m.id === mission.id);
    if (i >= 0) this.missions[i] = mission;
    else this.missions.unshift(mission);
    this.persist();
  }

  async removeByIncident(incidentId: string): Promise<number> {
    const before = this.missions.length;
    this.missions = this.missions.filter((m) => m.incidentId !== incidentId);
    this.persist();
    return before - this.missions.length;
  }

  private persist(): void {
    saveDevState("missions", this.missions);
  }
}
