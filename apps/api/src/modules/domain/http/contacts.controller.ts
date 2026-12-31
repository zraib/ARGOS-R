// ============================================================================
// IRIS — adaptateur HTTP : les alertes d'un compte, et qui tient quoi
//
// Les canaux et les messages sont dans `modules/comms` (ADR 0052). Ces trois
// lectures restent au domaine : elles parlent des entités et de leurs
// responsables, et gardent leur adresse.
// ============================================================================

import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { LeadsService } from "@/modules/domain/leads.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";

@ApiTags("domain")
@ApiBearerAuth()
@Controller()
export class ContactsController {
  constructor(
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    private readonly leads: LeadsService,
    private readonly means: MeansViewService,
  ) {}

  /** Les alertes gardées pour le compte connecté — celles qu'il aurait manquées hors ligne. */
  @Get("comms/notices")
  @RequirePermission("comms:view")
  @ApiReturns("Notice", { array: true })
  @ApiOperation({
    summary: "Alertes adressées au compte connecté (incident déclaré dans sa région…)",
    description: "Les plus récentes d'abord ; poussées aussi par le flux temps réel à ceux qui sont connectés.",
  })
  listNotices(@CurrentUser() user: AuthUser) {
    // Un partage qui se retire emporte l'alerte qui l'annonçait : elle nommait le moyen (ADR 0062).
    const reader = this.means.readerOf(user);
    return this.notices.listFor(user.username).filter((n) => n.kind !== "means" || reader.sees(n.means, n.meansId));
  }

  /**
   * Qui tient quoi. La fiche d'une unité, d'un abri ou d'un hôpital, et le
   * panneau de la carte, montrent le titulaire de l'entité et son état de
   * connexion ; l'état vient du flux de présence, ceci ne donne que le nom.
   * Même exposition que l'annuaire : un compte joignable n'est pas un secret.
   */
  @Get("comms/responsables")
  @RequirePermission("comms:view")
  @ApiReturns("Responsible", { array: true })
  @ApiOperation({
    summary: "Qui tient quoi — titulaire de chaque entité affectée et de chaque poste déployé",
    description: "Une ligne par (entité, titulaire) et par (incident, poste déployé). L'état de connexion vient du flux de présence.",
  })
  responsables(@CurrentUser() user: AuthUser) {
    // Le responsable DÉSIGNÉ d'abord (ADR 0035) : la fiche lit la première
    // ligne de l'entité ; le compte rattaché ne sert qu'à défaut.
    // Qui commande un moyen militaire se tait avec ce moyen, pour un compte civil.
    const reader = this.means.readerOf(user);
    return [...this.leads.responsibles(user.role), ...this.users.listResponsibles(user.role)].filter(
      (r) => r.kind === "incident" || reader.sees(r.kind === "equipment" ? "unit" : r.kind, r.entityId),
    );
  }

  /**
   * Les comptes qu'on peut désigner responsable d'une capacité — le champ
   * « Commandant », « Directeur » ou « Responsable » d'une fenêtre de
   * création. Même exposition que l'annuaire (matricule, nom, grade, rôles),
   * mais les comptes qui n'ont pas encore ouvert leur session y sont : on
   * désigne souvent un commandant le jour où l'on crée son compte.
   */
  @Get("leads/candidates")
  @RequirePermission("comms:view")
  @ApiReturns("LeadCandidate", { array: true })
  @ApiOperation({
    summary: "Comptes qu'on peut désigner responsable d'une capacité (commandant, directeur, responsable)",
    description: "Tous les comptes non suspendus visibles du lecteur, par nom. La désignation ne donne aucun droit au compte.",
  })
  leadCandidates(@CurrentUser() user: AuthUser) {
    return this.leads.candidates(user.role);
  }
}
