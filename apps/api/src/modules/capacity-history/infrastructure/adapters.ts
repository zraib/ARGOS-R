// ============================================================================
// IRIS — les registres de Capacité comptés pour un relevé, et l'horloge
//
// Les chiffres suivent les mêmes règles que les écrans : un établissement qui
// n'a pas déclaré son occupation ne compte pas dans les lits, un corps
// restitué n'occupe plus d'emplacement, un hôpital de campagne replié ne
// compte plus.
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import type { RosterService } from "@/modules/roster/application/roster.service";
import type { Load, ReadingSeries } from "@/modules/capacity-history/domain/readings";
import type { MeansKind } from "@/shared/sides";
import type { CapacitySources, ReadingsClock } from "@/modules/capacity-history/ports/capacity-history.ports";

/** Additionne une capacité et ce qui en est pris. */
export function sumLoad<T>(rows: readonly T[], total: (row: T) => number, used: (row: T) => number): Load {
  return rows.reduce((acc, r) => ({ total: acc.total + total(r), used: acc.used + used(r) }), { total: 0, used: 0 });
}

function countBy<T extends string>(values: readonly T[], keys: readonly T[]): Record<T, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<T, number>;
  for (const v of values) out[v] += 1;
  return out;
}

export class RegisterSources implements CapacitySources {
  constructor(
    private readonly domain: Pick<DomainService, "listHospitals" | "listShelters" | "listMorgues" | "listMortuaryRegistry" | "listUnits" | "sideOf">,
    private readonly fields: Pick<FieldHospitalsService, "network">,
    private readonly roster: Pick<RosterService, "people" | "allVehicles">,
  ) {}

  current(part?: "civil"): ReadingSeries {
    const counts = (kind: MeansKind, id: string) => part !== "civil" || this.domain.sideOf(kind, id) === "civil";
    const declared = this.domain.listHospitals().filter((h) => h.reportedAt && counts("hospital", h.id));
    const units = this.domain.listUnits().filter((u) => counts("unit", u.id));
    const strength = (dispo: string) => units.filter((u) => u.dispo === dispo).reduce((n, u) => n + u.eff, 0);
    return {
      beds: sumLoad(declared, (h) => h.lits, (h) => h.occ),
      icu: sumLoad(declared, (h) => h.rea, (h) => h.reaOcc),
      field: sumLoad(this.fields.network().filter((f) => counts("field_hospital", f.id)), (f) => f.cap, (f) => f.occ),
      shelters: sumLoad(this.domain.listShelters().filter((s) => counts("shelter", s.id)), (s) => s.capacity, (s) => s.occupants),
      morgues: {
        total: this.domain.listMorgues().filter((m) => counts("morgue", m.id)).reduce((n, m) => n + m.capacity, 0),
        used: this.domain.listMortuaryRegistry().filter((r) => r.status !== "released" && counts("morgue", r.mid)).length,
      },
      units: { ready: strength("ready"), standby: strength("standby"), deployed: strength("deployed") },
      people: countBy(this.roster.people().filter((p) => counts(p.holderKind, p.holderId)).map((p) => p.status), ["available", "deployed", "rest", "unavailable"]),
      vehicles: countBy(this.roster.allVehicles().filter((v) => counts(v.holderKind, v.holderId)).map((v) => v.status), ["available", "engaged", "maintenance", "out_of_service"]),
    };
  }
}

export class SystemReadingsClock implements ReadingsClock {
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
