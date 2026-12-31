// ============================================================================
// IRIS — les comptes, tels que le centre de communication les lit : quel siège
// chacun occupe, de quel côté il est, et qui peut écrire à qui (ADR 0052)
// ============================================================================

import { Injectable, Optional, type OnModuleInit } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import type { Seat } from "@/modules/comms/domain/channels";
import type { CommsDirectory, Person } from "@/modules/comms/ports/comms.ports";
import { DomainService } from "@/modules/domain/domain.service";
import { incidentReach } from "@/modules/domain/incident-reach";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { accountName } from "@/modules/iam/account-name";
import { rankTitle } from "@/shared/armes";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import type { Role } from "@/shared/permissions";
import { assignmentsAt, responsibilityOfRole, type Assignments } from "@/shared/responsibilities";

/** Un compte joignable, et de quoi le trouver : son rôle, sa région, l'opération où il sert. */
export interface Contact extends Person {
  roles: Role[];
  region?: string;
  incidentId?: string;
  /** N'a encore jamais ouvert de session : il lira à sa première connexion. */
  neverSeen?: true;
}

/** Initiales d'une identité, sans grade abrégé en tête : « Cdt. H. Alami » donne HA. */
export function initialsOf(identite: string): string {
  const mots = identite.replace(/^[A-Za-zÀ-ÿ-]+\.\s*(?=\S+\s)/, "").split(/\s+/).filter(Boolean);
  const lettres = mots.map((m) => m.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "").join("");
  return (lettres || identite.replace(/[^\p{L}\p{N}]/gu, "") || "?").slice(0, 2).toUpperCase();
}

type Session = Pick<AuthUser, "username" | "role" | "scope">;

/** Ce compte tient-il une unité, un hôpital ou un autre moyen militaire ? Le nommer à un civil nommerait le moyen. */
const holdsMilitaryMeans = (role: Role, side: Seat["side"]) => side === "military" && !!responsibilityOfRole(role);

@Injectable()
export class AccountsDirectory implements CommsDirectory, OnModuleInit {
  constructor(
    private readonly users: UsersService,
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly means: MeansViewService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** Un civil ne lit pas non plus, dans la liste des présents, qui tient un moyen militaire. */
  onModuleInit(): void {
    const session = (p: { matricule: string; role: string }): Session => ({ username: p.matricule, role: p.role as Role, scope: this.users.resolveScope(p.matricule) });
    this.realtime?.restrictPresence((viewer, other) => {
      const [v, o] = [session(viewer), session(other)];
      return !holdsMilitaryMeans(o.role, this.sideOf(o.role, o.scope)) || this.sideOf(v.role, v.scope) === "military";
    });
  }

  /** Le siège d'une session : son rôle du moment, sa portée relue dans le registre. */
  seatOf(user: Session): Seat {
    let reach: ((incidentId: string) => boolean) | undefined;
    return {
      username: user.username,
      role: user.role,
      side: this.sideOf(user.role, user.scope),
      ...this.whereabouts(user.role, user.scope),
      // Calculée au premier incident demandé : la plupart des canaux n'en dépendent pas.
      reaches: (id) => (reach ??= incidentReach(user as AuthUser, this.domain, this.visibility))(id),
    };
  }

  personOf(matricule: string): Person | undefined {
    const u = this.accounts().find((x) => x.matricule.toLowerCase() === matricule.toLowerCase());
    if (!u) return undefined;
    const role = u.roles[0];
    return { matricule: u.matricule, nom: u.prenom ? `${u.prenom} ${u.nom}` : u.nom, initials: initialsOf(u.prenom ? `${u.prenom} ${u.nom}` : u.nom), grade: rankTitle(u), role, side: this.sideOf(role, u.assignments) };
  }

  signatureOf(matricule: string): string {
    return accountName(this.users, matricule);
  }

  initialsOf(matricule: string): string {
    return this.personOf(matricule)?.initials ?? initialsOf(matricule.replace(/[._-]+/g, " "));
  }

  reachable(seat: Seat, matricule: string): Person | undefined {
    const u = this.users.list(seat.role).find((x) => x.matricule.toLowerCase() === matricule.trim().toLowerCase());
    if (!u || u.status !== "active") return undefined;
    const person = this.personOf(u.matricule);
    // Qui tient une unité ou un hôpital militaire se tait avec elle pour un compte civil.
    if (!person || (seat.side === "civil" && holdsMilitaryMeans(person.role as Role, person.side))) return undefined;
    return person;
  }

  /** L'annuaire de ce compte : les comptes en service qu'il peut joindre. */
  contactsOf(seat: Seat): Contact[] {
    return this.users
      .list(seat.role)
      .filter((u) => u.status === "active" && u.matricule.toLowerCase() !== seat.username.toLowerCase())
      .flatMap((u) => {
        const person = this.reachable(seat, u.matricule);
        if (!person) return [];
        const { region, incident } = this.whereabouts(person.role as Role, u.assignments);
        return [{ ...person, roles: u.roles, ...(region ? { region } : {}), ...(incident && seat.reaches(incident) ? { incidentId: incident } : {}), ...(u.lastLogin ? {} : { neverSeen: true as const }) }];
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }

  seats(): Seat[] {
    return this.accounts().flatMap((u) => u.roles.map((role) => this.seatOf({ username: u.matricule, role, scope: assignmentsAt(u.roles as Role[], u.assignments, role as Role) })));
  }

  online(): Seat[] {
    return (this.realtime?.online() ?? []).map((p) => {
      const scope = this.users.resolveScope(p.matricule, { role: p.role as Role });
      return this.seatOf({ username: p.matricule, role: p.role as Role, ...(scope ? { scope } : {}) });
    });
  }

  private accounts() {
    return this.users.list().filter((u) => u.status === "active");
  }

  private sideOf(role: Role, scope: Assignments | undefined): Seat["side"] {
    return this.means.isCivil({ role, ...(scope ? { scope } : {}) }) ? "civil" : "military";
  }

  private whereabouts(role: Role, scope: Assignments | undefined): Pick<Seat, "region" | "incident"> {
    const kind = responsibilityOfRole(role);
    const entity = kind && scope?.[kind];
    const region = scope?.region ?? (kind && entity ? this.domain.regionOfEntity(kind, entity) : undefined);
    return { ...(region ? { region } : {}), ...(scope?.incident ? { incident: scope.incident } : {}) };
  }
}
