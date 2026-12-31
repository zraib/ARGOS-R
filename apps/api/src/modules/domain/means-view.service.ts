// ============================================================================
// IRIS — ce qu'un compte voit des moyens (`shared/sides.ts`)
//
// La doctrine de visibilité dit QUELS INCIDENTS un compte voit. Ce service dit
// QUELS MOYENS : un militaire les voit tous ; un compte civil ne voit rien des
// moyens militaires, sauf ceux que le PC FAR partage sur un incident qu'il voit
// (réponse du commandement, 31 décembre 2026).
//
// Un compte est civil par son rôle (Ministère de l'Intérieur, Wali, PC
// opérationnel) ou, pour un responsable, par l'entité qu'il tient : le
// directeur d'un hôpital civil est un civil, celui d'un hôpital militaire non.
//
// C'est le SEUL endroit qui tranche : tout ce qui nomme un moyen (listes,
// fiche d'incident, tableau de bord, ordres, besoins, mouvements, comptes
// rendus) passe par le lecteur rendu ici. `means-privacy.authz.spec.ts` ouvre
// toutes les lectures de l'API avec des comptes civils et vérifie qu'aucun
// moyen militaire n'y paraît.
// ============================================================================

import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "@/common/types/auth-user";
import { DomainService } from "@/modules/domain/domain.service";
import type { FeedItem, Incident, SubIncident } from "@/modules/domain/domain.types";
import { readsNames } from "@/modules/domain/names";
import { incidentReach } from "@/modules/domain/incident-reach";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { UsersService } from "@/modules/iam/users.service";
import { isCollaborateurCivil, responsibilityOfRole } from "@/shared/responsibilities";
import { assignableSides, maintainRefusal, type MeansKind, type Side } from "@/shared/sides";

/** Le lecteur, pour le temps d'une requête. */
export interface MeansReader {
  /** Compte civil : les moyens militaires non partagés lui sont tus. */
  readonly civil: boolean;
  /** Ce compte voit-il ce moyen ? Un moyen inconnu n'est jamais visible d'un civil. */
  sees(kind: MeansKind, id: string): boolean;
  /**
   * Ce texte cite-t-il un moyen que le lecteur ne voit pas ? Les textes libres
   * (fil, main courante, formulaires) ne passent pas par les registres : la
   * règle y cherche les noms.
   */
  cites(text: string): boolean;
  /** Le même contenu, ces noms remplacés : pour une fiche qui reste utile sans eux. */
  mask<T>(value: T): T;
}

/** Ce qu'un civil lit à la place du nom d'un moyen militaire. */
const HIDDEN_NAME = "Moyen militaire";

/** Applique `fn` à tous les textes d'un contenu JSON. */
function mapText<T>(value: T, fn: (text: string) => string): T {
  if (typeof value === "string") return fn(value) as T;
  if (Array.isArray(value)) return value.map((v) => mapText(v, fn)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapText(v, fn)])) as T;
  return value;
}

/** Ce qu'il faut savoir d'une session : son rôle et ses affectations. */
export type MeansViewer = Pick<AuthUser, "role" | "scope">;

/** Le lecteur militaire : rien ne lui est tu. */
export const ALL_MEANS: MeansReader = { civil: false, sees: () => true, cites: () => false, mask: (value) => value };

type Responders = NonNullable<Incident["responders"]>;

@Injectable()
export class MeansViewService {
  constructor(
    private readonly domain: DomainService,
    private readonly visibility: VisibilityService,
    private readonly users: UsersService,
  ) {}

  /** Ce compte est-il celui d'un civil ? Un responsable sans entité l'est aussi : dans le doute, il voit moins. */
  isCivil(user: MeansViewer): boolean {
    if (isCollaborateurCivil(user.role)) return true;
    const kind = responsibilityOfRole(user.role);
    if (!kind) return false;
    const id = user.scope?.[kind];
    return !id || this.domain.sideOf(kind, id) !== "military";
  }

  readerOf(user: MeansViewer): MeansReader {
    if (!this.isCivil(user)) return ALL_MEANS;
    const reach = incidentReach(user as AuthUser, this.domain, this.visibility);
    const shared = new Set(
      this.domain
        .listIncidents()
        .filter((i) => i.shares?.length && !i.archived && reach(i.id))
        .flatMap((i) => (i.shares ?? []).map((s) => `${s.kind}:${s.id}`)),
    );
    const sees = (kind: MeansKind, id: string) => shared.has(`${kind}:${id}`) || this.domain.sideOf(kind, id) === "civil";
    // Lus une fois par requête, et seulement si un texte est à vérifier ; le plus long d'abord : un nom peut en contenir un autre.
    let names: string[] | undefined;
    const hidden = () => (names ??= this.domain.listMeansNames().filter((m) => m.nom.length > 3 && !sees(m.kind, m.id)).map((m) => m.nom).sort((x, y) => y.length - x.length));
    return {
      civil: true,
      sees,
      cites: (text) => hidden().some((n) => text.includes(n)),
      mask: (value) => mapText(value, (text) => hidden().reduce((t, n) => t.replaceAll(n, HIDDEN_NAME), text)),
    };
  }

  /**
   * Chaque côté tient ses fiches : un compte civil ne modifie pas un moyen
   * militaire, même partagé, et le PC FAR ne tient pas les établissements civils.
   * L'Administration tient les deux ; un responsable tient la sienne (`ScopeGuard`).
   * Un moyen que le compte ne voit pas est introuvable, pas interdit.
   */
  assertMaintains(user: AuthUser, kind: MeansKind, id: string): void {
    const side = this.domain.sideOf(kind, id);
    if (!side || this.maintains(user, side)) return;
    if (!this.readerOf(user).sees(kind, id)) throw new NotFoundException(`Introuvable : ${id}`);
    throw new ForbiddenException(maintainRefusal(side));
  }

  sideOf(kind: MeansKind, id: string): Side | undefined {
    return this.domain.sideOf(kind, id);
  }

  /** Ce compte tient-il les fiches de ce côté ? */
  maintains(user: AuthUser, side: Side | undefined): boolean {
    return !side || !!responsibilityOfRole(user.role) || assignableSides(user.role).includes(side);
  }

  /**
   * Un hôpital de campagne qui a son responsable est tenu par lui seul (réponse
   * 67) : ses lits, son tri, son personnel, ses véhicules. L'Administration
   * garde la main sur les fiches ; les autres lisent.
   */
  keepsField(user: AuthUser, fieldHospitalId: string): boolean {
    if (user.role === "admin" || user.role === "superadmin") return true;
    if (responsibilityOfRole(user.role) === "field_hospital") return user.scope?.field_hospital === fieldHospitalId;
    return this.users.holdersOf("field_hospital", fieldHospitalId).length === 0;
  }

  assertKeepsField(user: AuthUser, fieldHospitalId: string): void {
    if (!this.keepsField(user, fieldHospitalId)) {
      throw new ForbiddenException("Cet hôpital de campagne est tenu par son responsable : il déclare lui-même ses lits, son personnel et ses véhicules.");
    }
  }

  /**
   * Qui valide l'identité d'un corps et le remet à la famille : le responsable de
   * la morgue (réponse 72), l'Administration, et, tant que le site n'a pas de
   * responsable, ceux qui tiennent sa fiche et lisent les noms.
   */
  validatesBodies(user: AuthUser, mid: string): boolean {
    if (user.role === "admin" || user.role === "superadmin") return true;
    const kind = responsibilityOfRole(user.role);
    if (kind) return kind === "morgue" && user.scope?.morgue === mid;
    const writes = user.permissions === "*" || user.permissions.includes("morgue:update");
    return writes && readsNames(user) && this.maintains(user, this.domain.sideOf("morgue", mid)) && this.users.holdersOf("morgue", mid).length === 0;
  }

  /** Un responsable tient SON entité : en ouvrir une autre revient à ceux qui tiennent le réseau. */
  assertOpensSites(user: AuthUser): void {
    if (responsibilityOfRole(user.role)) {
      throw new ForbiddenException("Un responsable tient l'entité qu'on lui a confiée. En ouvrir une autre revient aux cellules logistiques ou à l'Administration.");
    }
  }

  /**
   * Dire qu'un moyen est militaire ou civil décide de qui le voit et de qui le
   * tient : seule l'Administration, qui tient les deux côtés, l'en fait changer.
   */
  assertChangesSide(user: AuthUser): void {
    if (responsibilityOfRole(user.role) || assignableSides(user.role).length < 2) {
      throw new ForbiddenException("Passer un moyen du côté militaire au côté civil, ou l'inverse, revient à l'Administration.");
    }
  }

  /**
   * Le côté d'un moyen que ce compte crée ou déploie : le sien, puisqu'il ne
   * tiendrait pas la fiche de l'autre. L'Administration choisit.
   */
  sideToCreate(user: AuthUser, asked: Side | undefined, fallback: Side): Side {
    const held: readonly Side[] = this.isCivil(user) ? ["civil"] : assignableSides(user.role);
    if (asked && !held.includes(asked)) throw new ForbiddenException(maintainRefusal(asked));
    return asked ?? (held.includes(fallback) ? fallback : held[0]);
  }

  /** L'incident tel que le lecteur le reçoit : sans les moyens qu'il ne voit pas, ni la liste des partages. */
  incident(inc: Incident, reader: MeansReader): Incident {
    if (!reader.civil) return inc;
    const { shares: _tu, militaryLosses: _pertes, declaredMilitary: _declarees, ...rest } = inc;
    return {
      ...rest,
      ...(inc.responders ? { responders: this.responders(inc.responders, reader) } : {}),
      ...(inc.subIncidents ? { subIncidents: inc.subIncidents.map((s) => this.subIncident(s, reader)) } : {}),
    };
  }

  private responders(r: Responders, reader: MeansReader): Responders {
    return {
      units: r.units.filter((id) => reader.sees("unit", id)),
      hospitals: r.hospitals.filter((id) => reader.sees("hospital", id)),
      ...(r.morgues ? { morgues: r.morgues.filter((id) => reader.sees("morgue", id)) } : {}),
    };
  }

  private subIncident(s: SubIncident, reader: MeansReader): SubIncident {
    if (!s.responders) return s;
    const { units, hospitals } = this.responders(s.responders, reader);
    return { ...s, responders: { units, hospitals } };
  }

  /**
   * La liste d'intervenants qu'un lecteur renvoie REMPLACE celle de la fiche :
   * sans ce complément, un civil qui corrige la fiche en retirerait les moyens
   * militaires qu'on lui a tus.
   */
  complete(sent: Responders, before: Responders | undefined, reader: MeansReader): Responders {
    if (!reader.civil || !before) return sent;
    const add = (list: string[], old: string[] | undefined, kind: MeansKind) => [...new Set([...list, ...(old ?? []).filter((id) => !reader.sees(kind, id))])];
    return {
      units: add(sent.units, before.units, "unit"),
      hospitals: add(sent.hospitals, before.hospitals, "hospital"),
      ...(sent.morgues || before.morgues ? { morgues: add(sent.morgues ?? before.morgues ?? [], before.morgues, "morgue") } : {}),
    };
  }

  /** Une ligne du fil se tait si elle parle d'un moyen que le lecteur ne voit pas. */
  readsFeed(line: FeedItem, reader: MeansReader): boolean {
    if (!reader.civil) return true;
    if (line.about && !reader.sees(line.about.kind, line.about.id)) return false;
    if (reader.cites(line.txt)) return false;
    if (line.about) return true;
    // Les lignes d'ordre écrites avant que leur moyen soit noté : on ne sait pas de qui elles parlent.
    return !/^M-\d/.test(line.txt);
  }
}
