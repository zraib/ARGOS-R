// ============================================================================
// IRIS — adaptateurs du triage de masse : comptes, incidents, lits, alertes
// ============================================================================

import type { DeathsService } from "@/modules/domain/deaths.service";
import type { DomainService } from "@/modules/domain/domain.service";
import type { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { specialtyOfWard } from "@/modules/field-hospitals/domain/care-specialties";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { BedSite } from "@/modules/triage/domain/beds";
import type { BedSiteKind, EntrustedBody, TriageCount } from "@/modules/triage/domain/triage";
import type { BedStep, FieldSite, TriageBeds, TriageBodies, TriageClock, TriageDirectory, TriageEvents, TriageIncidents } from "@/modules/triage/ports/triage.ports";
import { sideOfHospitalKind } from "@/shared/sides";

export class UsersDirectory implements TriageDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

export class DomainTriageIncidents implements TriageIncidents {
  constructor(private readonly domain: Pick<DomainService, "listIncidents" | "findIncident" | "setTriaged">) {}

  open(): { id: string; titre: string }[] {
    return this.domain
      .listIncidents()
      .filter((i) => i.st !== "closed" && !i.archived)
      .map(({ id, titre }) => ({ id, titre }));
  }

  titleOf(id: string): string | undefined {
    return this.domain.findIncident(id)?.titre;
  }

  positionOf(id: string): [number, number] | undefined {
    return this.domain.findIncident(id)?.ll;
  }

  count(counts: ReadonlyMap<string, TriageCount>): void {
    this.domain.setTriaged(counts);
  }
}

/** Les hôpitaux du domaine et les hôpitaux de campagne de leur module, lus ensemble. */
export class StationBeds implements TriageBeds {
  constructor(
    private readonly domain: DomainService,
    private readonly fields: Pick<FieldHospitalsService, "network" | "setReserved" | "shift">,
    private readonly users: Pick<UsersService, "answers">,
  ) {}

  sites(): BedSite[] {
    return [...this.hospitals(), ...this.fieldHospitals()];
  }

  site(kind: BedSiteKind, id: string): BedSite | undefined {
    return (kind === "hospital" ? this.hospitals() : this.fieldHospitals()).find((s) => s.id === id);
  }

  field(id: string): FieldSite | undefined {
    const f = this.domain.findField(id);
    return f && { id, nom: f.nom, ll: f.ll, parentId: f.hid, open: f.open, ...(f.incidentId ? { incidentId: f.incidentId } : {}), answers: this.answers("field_hospital", id) };
  }

  setReserved(counts: ReadonlyMap<string, number>): void {
    const of = (kind: BedSiteKind) => new Map([...counts].filter(([key]) => key.startsWith(`${kind}:`)).map(([key, n]) => [key.slice(kind.length + 1), n]));
    this.domain.setReservedBeds(of("hospital"));
    this.fields.setReserved(of("field_hospital"));
  }

  shift(kind: BedSiteKind, id: string, delta: number): void {
    if (kind === "hospital") this.domain.shiftOccupancy(id, delta);
    else this.fields.shift(id, delta);
  }

  private answers(kind: BedSiteKind, id: string): boolean {
    return this.users.answers(kind, id);
  }

  /** Un hôpital qui n'a rien déclaré n'a pas de lit à offrir : on ne sait pas. */
  private hospitals(): BedSite[] {
    return this.domain
      .listHospitals()
      .filter((h) => h.reportedAt)
      .map((h) => {
        const wards = this.domain.listWards(h.id).filter((w) => w.statut !== "closed");
        const known = wards.flatMap((w) => specialtyOfWard(w.nom) ?? []);
        return {
          kind: "hospital" as const,
          id: h.id,
          nom: h.nom,
          ville: h.ville,
          military: sideOfHospitalKind(h.kind) === "military",
          ll: h.ll,
          free: Math.max(0, h.lits - h.occ - (h.reserved ?? 0)),
          icuFree: h.rea > 0 ? Math.max(0, h.rea - h.reaOcc) : null,
          // La réanimation se déclare sur la fiche ; seule, elle ne dit rien des autres services.
          specialties: known.length > 0 ? [...new Set([...known, ...(h.rea > 0 ? ["rea"] : [])])] : [],
          answers: this.answers("hospital", h.id),
        };
      });
  }

  private fieldHospitals(): BedSite[] {
    return this.fields.network().map((f) => ({
      kind: "field_hospital" as const,
      id: f.id,
      nom: f.nom,
      ville: this.domain.findField(f.id)?.ville ?? "",
      military: sideOfHospitalKind(f.kind) === "military",
      ll: f.ll,
      free: Math.max(0, f.cap - f.occ - f.reserved),
      icuFree: null,
      specialties: f.specialties,
      answers: this.answers("field_hospital", f.id),
    }));
  }
}

/** Le corps d'une victime triée, confié à une morgue : la même règle qu'un décès à l'hôpital (ADR 0070). */
export class DomainBodies implements TriageBodies {
  constructor(
    private readonly deaths: Pick<DeathsService, "record">,
    private readonly domain: Pick<DomainService, "findMorgue">,
  ) {}

  entrust(...[{ tag, note, ...body }, from, teller]: Parameters<TriageBodies["entrust"]>): EntrustedBody {
    const record = this.deaths.record(
      { kind: from.site?.kind ?? "field", ...(from.site ? { id: from.site.id } : {}), label: from.label },
      { ...body, note: [`Étiquette ${tag}`, note?.trim()].filter(Boolean).join(" · ") },
      // L'opération vient de la fiche, non d'une saisie : il n'y a rien à deviner.
      { ...teller, reaches: () => true },
    );
    return { id: record.mid, nom: this.domain.findMorgue(record.mid)?.nom ?? record.mid, recordId: record.id };
  }
}

/**
 * La demande sonne chez le responsable de l'établissement sollicité ; sa réponse,
 * chez celui qui a demandé. Une demande retirée ou un départ se disent à
 * l'établissement qui attendait.
 */
export class AccountTriageEvents implements TriageEvents {
  constructor(
    private readonly users: Pick<UsersService, "holdersOf">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "triage" });
  }

  bed({ step, victim, bed, actor, reason, next }: BedStep): void {
    const answered = step === "accepted" || step === "refused";
    const to = (answered ? [bed.by] : this.users.holdersOf(bed.kind, bed.id)).map((m) => m.toLowerCase()).filter((m) => m !== actor.username.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, {
      kind: "bed",
      step,
      victimId: victim.id,
      tag: victim.tag,
      color: victim.color,
      site: bed.nom,
      byName: actor.name,
      ...(answered ? {} : { about: [bed.id] }),
      ...(step === "asked" && victim.specialty ? { specialty: victim.specialty } : {}),
      ...(reason ? { note: reason } : {}),
      ...(next ? { next } : {}),
    });
  }
}

export class SystemClock implements TriageClock {
  now(): Date {
    return new Date();
  }
}
