// ============================================================================
// IRIS — adaptateurs des formulaires ICS vers le reste de l'API
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";
import type { IncidentCommand } from "@/modules/domain/domain.types";
import type { UsersService } from "@/modules/iam/users.service";
import type { IcsForm } from "@/modules/ics/domain/ics";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import type { IcsClock, IcsDirectory, IcsEvents, IcsIncidents } from "@/modules/ics/ports/ics.ports";
import { leadLabel } from "@/shared/leads";
import { isRole, roleHasPermission } from "@/shared/permissions";

/** Nom affiché d'un compte : « grade nom » tel que le registre le tient. */
export class UsersDirectory implements IcsDirectory {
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

const mayApprove = (role: string): boolean => isRole(role) && roleHasPermission(role, "ics:update");

/** Les incidents tenus par le domaine. */
export class DomainIncidents implements IcsIncidents {
  constructor(private readonly domain: Pick<DomainService, "findIncident">) {}

  exists(incidentId: string): boolean {
    return this.domain.findIncident(incidentId) !== undefined;
  }
}

/**
 * Un événement temps réel : les postes ouverts relisent les formulaires. Le
 * flux ne porte rien d'autre : chaque poste relit ce que sa portée lui donne.
 */
export class RealtimeIcsEvents implements IcsEvents {
  constructor(
    private readonly domain: Pick<DomainService, "findIncident">,
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emit">,
  ) {}

  changed(): void {
    this.realtime?.emit({ kind: "ics" });
  }

  /**
   * Soumis : les officiers des PC de l'opération qui peuvent l'approuver.
   * Approuvé ou renvoyé : celui qui l'a soumis et celui qui l'a ouvert.
   */
  moved(form: IcsForm, submitter?: string): void {
    const act = form.history[form.history.length - 1];
    if (act?.kind !== "status" || !act.status) return;
    const inc = this.domain.findIncident(form.incidentId);
    const to = act.status === "review" ? this.approvers(inc?.command) : [form.by, ...(submitter ? [submitter] : [])];
    const others = [...new Set(to.map((m) => m.toLowerCase()))].filter((m) => m !== act.by.toLowerCase());
    if (others.length === 0) return;
    this.notices.push(others, {
      kind: "ics",
      step: act.status === "draft" ? "returned" : act.status,
      formId: form.id,
      form: form.kind,
      incidentId: form.incidentId,
      titre: inc?.titre ?? form.incidentId,
      byName: act.byName,
      ...(act.note ? { note: act.note } : {}),
    });
  }

  private approvers(command: IncidentCommand | undefined): string[] {
    const far = command?.far && !command.far.ended ? command.far : undefined;
    const seats = far ? [...far.seats, ...(command?.tactical ?? []).flatMap((p) => p.seats)] : [];
    return seats.filter((s) => mayApprove(s.role)).map((s) => s.matricule);
  }
}

export class SystemClock implements IcsClock {
  now(): Date {
    return new Date();
  }
}
