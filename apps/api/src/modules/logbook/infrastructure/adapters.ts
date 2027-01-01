// ============================================================================
// IRIS — adaptateurs de la main courante vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import { hiddenNameIn } from "@/modules/domain/means-names";
import { accountName } from "@/modules/iam/account-name";
import type { UsersService } from "@/modules/iam/users.service";
import type { LogbookClock, LogbookDirectory, LogbookEvents, LogbookIncidents } from "@/modules/logbook/ports/logbook.ports";
import type { RealtimeService } from "@/modules/realtime/realtime.service";

export class DomainLogbookIncidents implements LogbookIncidents {
  constructor(private readonly domain: DomainService) {}

  isOpen(incidentId: string): boolean {
    const inc = this.domain.findIncident(incidentId);
    return !!inc && !inc.archived && inc.st !== "closed";
  }

  hiddenNameIn(incidentId: string, text: string): string | undefined {
    return hiddenNameIn(this.domain, incidentId, text);
  }
}

export class AccountLogbookDirectory implements LogbookDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    return accountName(this.users, username);
  }
}

export class LiveLogbookEvents implements LogbookEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit">) {}

  changed(): void {
    this.realtime?.emit({ kind: "logbook" });
  }
}

export class SystemClock implements LogbookClock {
  now(): Date {
    return new Date();
  }
}
