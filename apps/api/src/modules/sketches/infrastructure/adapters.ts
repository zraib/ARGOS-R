// ============================================================================
// IRIS — adaptateurs des croquis vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import { hiddenNameIn, militaryNameIn } from "@/modules/domain/means-names";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { SketchClock, SketchDirectory, SketchEvents, SketchIncidents } from "@/modules/sketches/ports/sketches.ports";

export class DomainSketchIncidents implements SketchIncidents {
  constructor(private readonly domain: DomainService) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived && inc.st !== "closed";
  }

  hiddenNameIn(incidentId: string | undefined, text: string): string | undefined {
    return incidentId ? hiddenNameIn(this.domain, incidentId, text) : militaryNameIn(this.domain, text);
  }
}

export class AccountSketchDirectory implements SketchDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

export class LiveSketchEvents implements SketchEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "sketches" });
  }
}

export class SystemClock implements SketchClock {
  now(): Date {
    return new Date();
  }
}
