import { interval, map, merge, of, type Observable } from "rxjs";
import {
  Controller,
  Get,
  Query,
  Req,
  Sse,
  type MessageEvent,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { HEARTBEAT_MS, RealtimeService } from "@/modules/realtime/realtime.service";

// ============================================================================
// ARGOS — flux temps réel (lot COMMS)
//
// Le flux est GARDÉ comme le reste : `comms:view`. Un canal poussé en temps
// réel doit être soumis aux mêmes droits qu'un canal lu par requête, sinon le
// temps réel devient la porte dérobée du RBAC : `modules/comms` n'y pousse un
// message qu'aux comptes qui lisent son canal.
// ============================================================================

@ApiTags("comms")
@ApiBearerAuth()
@Controller("comms")
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse("stream")
  @RequirePermission("comms:view")
  @ApiOperation({
    summary: "Flux temps réel des communications (Server-Sent Events).",
    description:
      "Pousse les messages, les changements de canaux et la liste des présents. LA PRÉSENCE EST LA " +
      "CONNEXION : un compte est en ligne tant que son flux est ouvert — fermer l'onglet suffit à le " +
      "retirer, sans qu'aucun état déclaratif ne puisse mentir. Un battement toutes les 25 s garde la " +
      "connexion ouverte à travers les intermédiaires et sert de preuve de vie.",
  })
  @ApiQuery({
    name: "tab",
    required: false,
    description:
      "Identifiant de l'onglet (8 à 64 lettres, chiffres, - ou _), tiré au hasard par le poste à son chargement. " +
      "Une place dans une salle vocale tient tant que l'onglet qui l'a prise garde son flux ouvert.",
  })
  stream(@CurrentUser() user: AuthUser, @Req() req: Request, @Query("tab") tab?: string): Observable<MessageEvent> {
    const { events, close } = this.realtime.open(user.username, user.role, readTab(tab));
    // La fermeture est déclenchée par la REQUÊTE, seule à savoir que le client
    // est parti. Sans cela un flux mort resterait « en ligne » indéfiniment.
    req.on("close", close);

    // `data` doit être une chaîne ou un objet : un nombre nu ne passe pas le
    // contrat SSE de Nest.
    const battements = interval(HEARTBEAT_MS).pipe(map(() => ({ type: "ping", data: { at: Date.now() } }) as MessageEvent));
    const flux = events.pipe(map((e) => ({ type: e.kind, data: e }) as MessageEvent));

    // LA PRÉSENCE INITIALE EST PLACÉE EN TÊTE, explicitement. `open()` la
    // diffuse aussi, mais à ce moment Nest ne s'est pas encore abonné au flux :
    // un `Subject` ne rejoue rien, et le nouvel arrivant ne recevait donc jamais
    // sa PROPRE liste — il voyait le poste vide jusqu'à ce que quelqu'un d'autre
    // se connecte ou parte. Différer d'un tour de boucle « marcherait » aussi,
    // mais reposerait sur un ordre d'exécution que rien ne garantit.
    const initiale = of({
      type: "presence",
      data: { kind: "presence", online: this.realtime.onlineFor({ matricule: user.username, role: user.role }) },
    } as MessageEvent);

    return merge(initiale, flux, battements);
  }

  @Get("presence")
  @RequirePermission("comms:view")
  @ApiReturns("Presence")
  @ApiOperation({
    summary: "Comptes actuellement connectés.",
    description:
      "Doublon volontaire du flux : un écran qui vient d'ouvrir doit connaître l'état sans attendre " +
      "le prochain changement. Deux onglets d'un même officier font UN présent, pas deux. Un compte civil n'y lit " +
      "pas qui tient une unité ou un hôpital militaire.",
  })
  presence(@CurrentUser() user: AuthUser) {
    return { online: this.realtime.onlineFor({ matricule: user.username, role: user.role }) };
  }
}

/** Un identifiant d'onglet mal formé est ignoré : le flux s'ouvre quand même, sans place vocale à tenir. */
function readTab(tab: unknown): string | undefined {
  return typeof tab === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(tab) ? tab : undefined;
}
