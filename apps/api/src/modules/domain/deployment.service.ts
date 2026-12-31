import type { SeatWanted } from "@/modules/domain/command.rules";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, type OnApplicationBootstrap } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { displayName, UsersService } from "@/modules/iam/users.service";
import { chargesOf, holdsEntity, isDeployableRole, isFarRole, mayDeploy, type ResponsibilityKind } from "@/shared/responsibilities";
import { ROLE_LABELS, type Role } from "@/shared/permissions";
import type { ManagedUserPublic } from "@/modules/iam/users.service";
import { rankTitle } from "@/shared/armes";
import { leadLabel } from "@/shared/leads";

// ============================================================================
// ARGOS — DÉPLOIEMENT D'UN POSTE SUR UNE OPÉRATION (lot V-2)
//
// Le lot V-1 a posé la doctrine : un compte du PC FAR ou du PC tactique ne voit
// que l'incident sur lequel il est déployé. Mais « être déployé » se réduisait alors à un champ modifiable
// par un `PATCH /iam/users/:id` — un geste d'ADMINISTRATION, noyé au milieu du
// grade et du téléphone.
//
// Or ce champ décide de ce qu'un officier voit. Le poser est un ACTE DE
// COMMANDEMENT : il a un auteur, une date, une opération, et il retire
// l'officier de celle qu'il servait. Ce service en fait un geste distinct,
// tracé au fil et au journal d'audit, et il en tient les règles :
//
//   • on ne déploie que sur une opération OUVERTE — armer un incident clos
//     n'engage personne ;
//   • on ne déploie que des POSTES DÉPLOYABLES — un responsable d'hôpital sert
//     plusieurs opérations à la fois, l'y cantonner l'aveuglerait sur les
//     autres ;
//   • UN SEUL incident à la fois — redéployer retire de l'opération précédente,
//     et ce retrait est écrit noir sur blanc plutôt que subi.
//
//   • on ne déploie que CEUX QU'ON DÉSIGNE (`mayDeploy`) : le COIA compose le PC
//     FAR et installe le PC tactique avec son chef, le chef du PC tactique
//     complète ses équipes. Aucun civil ne déploie un militaire.
//
// La permission (`incidents:update`) et la visibilité de l'incident sont
// tranchées avant, sur la route.
// ============================================================================

/** Un poste occupé sur une opération. */
export interface DeployedPost {
  matricule: string;
  nom: string;
  grade?: string;
  roles: string[];
  online: boolean;
}

/** Un compte déployable, avec l'opération qu'il sert déjà (`null` s'il n'en sert aucune). */
export interface DeployablePost extends DeployedPost {
  currentIncidentId: string | null;
}

/** Ce qu'un déploiement a effectivement changé. */
export interface DeploymentChange {
  matricule: string;
  incidentId: string;
  /** Opération quittée, si le compte en servait déjà une. */
  previousIncidentId: string | null;
  /** `false` quand le compte était déjà sur cette opération (geste sans effet). */
  changed: boolean;
  /** Celui qui a repris la fonction du même geste. */
  successor?: string;
}

/** Un déploiement ou un retrait, dit à ceux qui tiennent la composition des postes. */
export interface DeploymentMove extends DeploymentChange {
  withdrawn: boolean;
  /** La composition de l'opération d'arrivée est inscrite par celui qui déploie : seul le départ est à suivre. */
  composed: boolean;
  seat?: SeatWanted;
}

/** `silent` : pas de ligne au fil, celui qui déploie écrit la sienne. */
export interface DeployOptions {
  silent?: boolean;
  /** Le poste à tenir, et dans quel PC tactique, quand celui qui désigne le précise. */
  seat?: SeatWanted;
}

function toPost(u: ManagedUserPublic): DeployedPost {
  return {
    matricule: u.matricule,
    nom: leadLabel({ nom: displayName(u), grade: rankTitle(u) }) || u.matricule,
    grade: rankTitle(u),
    roles: [...u.roles],
    online: u.online,
  };
}

@Injectable()
export class DeploymentService implements OnApplicationBootstrap {
  /** Le dispositif militaire s'inscrit ici : même inversion que les cascades du domaine. */
  private follower: (move: DeploymentMove, actor: string) => void = () => undefined;
  /** Refuse, AVANT tout changement, un compte que le dispositif ne peut pas recevoir. */
  private admission: (incidentId: string, roles: readonly string[], seat?: SeatWanted) => void = () => undefined;

  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
  ) {
    // Un incident supprimé emporte ses déploiements. Sans ce retrait, les
    // comptes resteraient affectés à un identifiant fantôme : leur portée
    // resterait « incident », l'incident n'existerait plus, et ils ne verraient
    // plus jamais rien — un compte mort sans message d'erreur.
    this.domain.registerIncidentCascade(async (incidentId) => {
      this.withdrawAll(incidentId, "cascade:suppression");
    });
    // Un incident, une unité, un abri ou un site de démonstration auquel un
    // compte est affecté ou déployé sert encore : SEED_DEMO_DATA=off ne le retire pas.
    this.domain.registerDemoUsage((kind, id) =>
      this.users.list("superadmin").some((u) => (kind === "incident" ? u.assignments?.incident === id : holdsEntity(u.roles as Role[], u.assignments, kind, id))),
    );
    // Qui répond de quoi : le retard d'un compte rendu ne vaut que pour une entité tenue.
    this.domain.registerHeldEntities(() => {
      const held = new Set<string>();
      for (const u of this.users.list("superadmin")) {
        if (u.status !== "active") continue;
        for (const c of chargesOf(u.roles as Role[], u.assignments)) held.add(`${c.kind}:${c.id}`);
      }
      return held;
    });
    // Une entité dont un compte a la responsabilité ne se retire pas : le
    // compte resterait affecté à un identifiant qui n'existe plus, et ne
    // verrait plus rien (ADR 0032). On change d'abord son affectation.
    this.domain.registerRemovalGuard((kind, id) => {
      const accounts = this.users
        .list("superadmin")
        .filter((u) => {
          const holds = (k: ResponsibilityKind) => holdsEntity(u.roles as Role[], u.assignments, k, id);
          return holds(kind) || (kind === "unit" && holds("equipment"));
        })
        .map((u) => u.matricule);
      return accounts.length ? `${accounts.length > 1 ? "comptes responsables" : "compte responsable"} (${accounts.join(", ")}) à réaffecter` : undefined;
    });
  }

  /**
   * L'affectation de chaque compte est vérifiée à l'écriture : une entité
   * inconnue, ou une morgue fixe confiée à un responsable de morgue mobile, est
   * refusée avec sa raison.
   */
  onApplicationBootstrap(): void {
    this.users.registerEntityNames((kind, id) => this.domain.nameOfEntity(kind, id));
    this.users.registerEntityCheck((kind, id, morgueKind) => this.domain.missingEntity(kind, id, morgueKind));
  }

  follow(fn: (move: DeploymentMove, actor: string) => void, admission: (incidentId: string, roles: readonly string[], seat?: SeatWanted) => void): void {
    this.follower = fn;
    this.admission = admission;
  }

  /** Postes actuellement déployés sur cette opération, tels que `viewer` peut les voir. */
  listDeployed(incidentId: string, viewer: Role): DeployedPost[] {
    const inc = this.requireIncident(incidentId);
    const here = this.users.listDeployedOn(incidentId, viewer);
    // Un PC FAR qui conduit cet incident EN PLUS du sien y commande sans y être déployé.
    const far = inc.command?.far;
    const lead = far?.leadId && !far.ended ? this.users.listDeployedOn(far.leadId, viewer).filter((u) => u.roles.some((r) => isFarRole(r as Role))) : [];
    return [...lead, ...here].map(toPost);
  }

  /**
   * Comptes que `viewer` PEUT déployer, avec leur affectation courante — pour que
   * le commandement voie, avant de cliquer, qui il s'apprête à retirer d'ailleurs.
   */
  listDeployable(viewer: Role): DeployablePost[] {
    return this.users.listDeployable(viewer).filter((u) => mayDeploy(viewer, u.roles as Role[])).map((u) => ({
      ...toPost(u),
      currentIncidentId: u.assignments?.incident ?? null,
    }));
  }

  /**
   * Déploie un compte sur une opération. Remplace son affectation précédente.
   * `by` est le rôle de celui qui envoie ; absent, c'est la station (un
   * déclarant qui prend la tête de l'incident qu'il vient d'ouvrir, un poste
   * posé sur la carte par le Super Administrateur).
   */
  deploy(incidentId: string, matricule: string, actor: string, by?: Role, options: DeployOptions = {}): DeploymentChange {
    const inc = this.requireIncident(incidentId);
    if (inc.archived || inc.st === "closed") {
      throw new ConflictException(
        `L'opération ${incidentId} est close ou archivée : on n'y déploie plus de poste.`,
      );
    }

    // Lu en portée superadmin : le SERVICE doit connaître tout le registre pour
    // trancher « poste déployable ou non ». Ce que l'appelant a le droit de
    // VOIR est une autre question, tranchée par les listes ci-dessus.
    const target = this.users.listDeployable().find((u) => u.matricule === matricule);
    if (!target) {
      // Distinguer les deux causes : le compte n'existe pas, ou son rôle n'est
      // pas déployable. Un message unique ferait chercher au mauvais endroit.
      const exists = this.users.list("superadmin").some((u) => u.matricule === matricule);
      if (!exists) throw new NotFoundException(`Compte inconnu : ${matricule}`);
      throw new BadRequestException(
        `${matricule} n'occupe pas un poste déployable. Le PC opérationnel suit toute sa région, et les responsables ` +
          `d'hôpital, d'unité et de morgue servent plusieurs opérations à la fois : les cantonner à une seule les priverait des autres.`,
      );
    }
    this.assertCommands(by, target.roles as Role[], matricule);

    if (target.assignments?.incident === incidentId) {
      return { matricule, incidentId, previousIncidentId: incidentId, changed: false };
    }

    if (!options.silent) this.admission(incidentId, target.roles, options.seat);
    const { previous } = this.users.setDeployment(matricule, incidentId);
    const who = toPost(target).nom;
    const roles = target.roles.map((r) => ROLE_LABELS[r as Role] ?? r).join(", ");
    if (!options.silent) {
      this.domain.pushFeed(
        previous
          ? `${who} (${roles}) redéployé de ${previous} vers ${incidentId} — par ${actor}`
          : `${who} (${roles}) déployé sur ${incidentId} — par ${actor}`,
        "bg-or-500",
        incidentId,
      );
    }
    const change: DeploymentChange = { matricule, incidentId, previousIncidentId: previous, changed: true };
    this.follower({ ...change, withdrawn: false, composed: !!options.silent, ...(options.seat ? { seat: options.seat } : {}) }, actor);
    return change;
  }

  /** Retire un compte de l'opération. */
  withdraw(incidentId: string, matricule: string, actor: string, by?: Role, options: DeployOptions = {}): DeploymentChange {
    this.requireIncident(incidentId);
    const target = this.users.list("superadmin").find((u) => u.matricule === matricule);
    if (!target) throw new NotFoundException(`Compte inconnu : ${matricule}`);
    if (target.assignments?.incident !== incidentId) {
      throw new ConflictException(`${matricule} n'est pas déployé sur ${incidentId}.`);
    }
    this.assertCommands(by, target.roles as Role[], matricule);

    this.users.setDeployment(matricule, null);
    if (!options.silent) this.domain.pushFeed(`${toPost(target).nom} retiré de ${incidentId} — par ${actor}`, "bg-rdia-500", incidentId);
    const change: DeploymentChange = { matricule, incidentId, previousIncidentId: incidentId, changed: true };
    this.follower({ ...change, withdrawn: true, composed: !!options.silent }, actor);
    return change;
  }

  /**
   * Retire TOUS les postes d'une opération. Appelé par la cascade de suppression.
   * Ne pousse rien au fil : l'incident lui-même y écrit déjà sa disparition, et
   * une ligne par officier noierait le message.
   */
  withdrawAll(incidentId: string, _actor: string): number {
    const deployed = this.users.listDeployedOn(incidentId);
    for (const u of deployed) this.users.setDeployment(u.matricule, null);
    return deployed.length;
  }

  private assertCommands(by: Role | undefined, target: readonly Role[], matricule: string): void {
    if (!by || mayDeploy(by, target)) return;
    throw new ForbiddenException(
      `${matricule} ne relève pas de votre désignation : le COIA compose le PC FAR et installe le PC tactique, le chef du PC FAR en installe un par zone, le chef du PC tactique complète ses équipes.`,
    );
  }

  private requireIncident(id: string) {
    const inc = this.domain.listIncidents().find((i) => i.id === id);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    return inc;
  }
}

export { isDeployableRole };
