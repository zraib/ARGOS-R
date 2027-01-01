// ============================================================================
// IRIS — adaptateurs des familles et des proches vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { IncidentVictim, MortuaryRecord } from "@/modules/domain/domain.types";
import type { Arrival } from "@/modules/families/domain/arrivals";
import type { News, Trace } from "@/modules/families/domain/relatives";
import type { FamiliesClock, FamiliesDirectory, FamiliesEvents, FamilyShelters, ShelterSite, TraceRegisters } from "@/modules/families/ports/families.ports";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";

export class DomainShelters implements FamilyShelters {
  constructor(private readonly domain: Pick<DomainService, "findShelter" | "updateShelter">) {}

  find(id: string): ShelterSite | undefined {
    const s = this.domain.findShelter(id);
    return s && { id: s.id, nom: s.nom, capacity: s.capacity, occupants: s.occupants };
  }

  setOccupants(id: string, occupants: number): void {
    this.domain.updateShelter(id, { occupants });
  }
}

const fullName = (p: { lastName?: string; firstName?: string }): string => [p.firstName, p.lastName].filter(Boolean).join(" ").trim();

/** Les victimes nommées des incidents et les registres des morgues, comme des traces. */
export class DomainRegisters implements TraceRegisters {
  constructor(private readonly domain: DomainService) {}

  traces(): Trace[] {
    const bodies = this.domain.listMortuaryRegistry();
    // Un mort du terrain a sa fiche de victime et son dossier : le dossier dit où il est, la fiche garde la clé.
    const filed = new Set(bodies.map((b) => b.victimId).filter(Boolean));
    const victims = this.domain.listIncidents().flatMap((i) => this.domain.listVictims(i.id));
    const soldiers = new Set(victims.filter((v) => v.military).map((v) => v.id));
    return [...victims.filter((v) => !filed.has(v.id)).flatMap((v) => this.victim(v)), ...bodies.flatMap((b) => this.body(b, !!b.victimId && soldiers.has(b.victimId)))];
  }

  private victim(v: IncidentVictim): Trace[] {
    const name = fullName(v);
    if (!name) return [];
    const site = v.hospitalId ? (this.domain.findHospital(v.hospitalId)?.nom ?? this.domain.findField(v.hospitalId)?.nom) : undefined;
    const inc = this.domain.findIncident(v.incidentId);
    const at = v.kind === "missing" && v.lastSeen ? v.lastSeen : (inc?.titre ?? v.incidentId);
    return [
      {
        key: `victim:${v.id}`,
        source: site ? "hospital" : "field",
        state: v.kind,
        name,
        place: site ? { id: v.hospitalId, name: site } : { name: at },
        incidentId: v.incidentId,
        ...(v.age === undefined ? {} : { age: v.age }),
        ...(v.sex ? { sex: v.sex } : {}),
        // Sans dossier de morgue, aucune autorité n'a signé.
        ...(v.kind === "dead" ? { signed: false } : {}),
        ...(v.military ? { military: true as const } : {}),
        reference: v.id,
        at: v.updatedAt,
      },
    ];
  }

  private body(b: MortuaryRecord, military: boolean): Trace[] {
    const signed = b.status === "identified" || b.status === "released";
    const name = b.identifiedAs || fullName(b);
    if (!name) return [];
    return [
      {
        key: b.victimId ? `victim:${b.victimId}` : `record:${b.id}`,
        source: "morgue",
        state: "dead",
        name,
        place: { id: b.mid, name: this.domain.findMorgue(b.mid)?.nom ?? b.mid },
        ...(b.incidentId ? { incidentId: b.incidentId } : {}),
        ...(b.age === undefined ? {} : { age: b.age }),
        ...(b.sex ? { sex: b.sex } : {}),
        signed,
        ...(military ? { military: true as const } : {}),
        reference: b.reference,
        at: b.updatedAt,
      },
    ];
  }
}

export class UsersDirectory implements FamiliesDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

/** L'équipe qui rappelle la famille : la Cellule opérations du PC tactique de l'opération, et celui qui a pris l'appel. */
export class AccountFamiliesEvents implements FamiliesEvents {
  constructor(
    private readonly users: Pick<UsersService, "listDeployedOn" | "holdersOf">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "families" });
  }

  announced(a: Arrival, shelter: string): void {
    const to = this.users.holdersOf("shelter", a.shelterId).filter((m) => m.toLowerCase() !== a.by.toLowerCase());
    if (to.length > 0) this.notices.push(to, { kind: "arrival", arrivalId: a.id, shelterId: a.shelterId, shelter, incidentId: a.incidentId, from: a.from, people: a.people, byName: a.byName });
  }

  news({ step, request, trace }: News): void {
    const team = this.users.listDeployedOn(request.incidentId).filter((u) => (u.roles as string[]).includes("pct_operations")).map((u) => u.matricule);
    this.notices.push([...new Set([request.by, ...team].map((m) => m.toLowerCase()))], {
      kind: "relative",
      step,
      requestId: request.id,
      incidentId: request.incidentId,
      sought: fullName(request.sought),
      place: trace.to?.name ?? trace.place.name,
      state: trace.state,
    });
  }
}

export class SystemClock implements FamiliesClock {
  now(): Date {
    return new Date();
  }

  every(ms: number, fn: () => void): () => void {
    const t = setInterval(fn, ms);
    // La cadence ne retient pas le processus (arrêt, fin des tests).
    t.unref?.();
    return () => clearInterval(t);
  }
}
