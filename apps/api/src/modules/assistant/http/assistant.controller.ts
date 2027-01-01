// ============================================================================
// IRIS — adaptateur HTTP de l'assistant
//
// Une route par TÂCHE, chacune sous le droit de l'écran qui la demande : le
// Copilot sous `assistant:view`, le brouillon d'incident sous
// `incidents:create`, la synthèse et la justification Hospinet sous
// `hospinet:view`, la rédaction d'un briefing sous `logbook:create`. Le poste n'envoie jamais de consigne système ni d'adresse
// de runtime : le serveur les choisit.
//
// Le Copilot répond au fil de l'eau en NDJSON (`application/x-ndjson`) : une
// ligne JSON par événement (`AssistantStreamEvent`). Un `fetch` du navigateur
// le lit avec son jeton, ce qu'un `EventSource` ne permet pas.
// ============================================================================

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AssistantService, type Caller } from "@/modules/assistant/application/assistant.service";
import { CopilotService } from "@/modules/assistant/application/copilot.service";
import { AssistantError } from "@/modules/assistant/domain/errors";
import type { AssistantAnswer, AssistantModelList, AssistantSettingsView, AssistantStatus } from "@/modules/assistant/domain/views";
import {
  AssistantPromptDto,
  CopilotRequestDto,
  IncidentDraftRequestDto,
  UpdateAssistantSettingsDto,
  WarmRequestDto,
} from "@/modules/assistant/http/dto";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SkipAudit } from "@/common/decorators/skip-audit.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import type { Permission } from "@/shared/permissions";

/** Même règle que la garde des permissions : `*` ou la permission nommée. */
function holds(user: AuthUser, permission: Permission): boolean {
  return user.permissions === "*" || user.permissions.includes(permission);
}

function caller(user: AuthUser): Caller {
  return { username: user.username, canChooseModel: holds(user, "assistant:update") };
}

/** Traduit une erreur de l'assistant en réponse HTTP. */
function toHttp(err: unknown): never {
  if (err instanceof AssistantError) {
    if (err.code === "busy") throw new HttpException(err.message, HttpStatus.TOO_MANY_REQUESTS);
    throw new BadRequestException(err.message);
  }
  throw err;
}

/** Un signal interrompu quand le poste ferme la connexion (onglet fermé, question annulée). */
function clientGone(req: Request, res: Response): AbortSignal {
  const ctrl = new AbortController();
  // `close` sur la RÉPONSE : la requête, elle, est close dès son corps lu.
  res.on("close", () => {
    if (!res.writableEnded) ctrl.abort();
  });
  req.on("aborted", () => ctrl.abort());
  return ctrl.signal;
}

@ApiTags("assistant")
@ApiBearerAuth()
@Controller("assistant")
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly copilotAnswers: CopilotService,
  ) {}

  @Get("status")
  @RequirePermission("assistant:view")
  @ApiReturns("AssistantStatus")
  @ApiOperation({ summary: "État de l'assistant : runtime joignable, modèle employé, ce que le compte peut régler" })
  status(@CurrentUser() user: AuthUser): Promise<AssistantStatus> {
    return this.assistant.status({ canChooseModel: holds(user, "assistant:update"), canConfigure: holds(user, "settings:update") });
  }

  @Get("models")
  @RequirePermission("assistant:view")
  @ApiReturns("AssistantModelList")
  @ApiQuery({ name: "refresh", required: false, description: "`1` pour relire le runtime sans attendre." })
  @ApiOperation({ summary: "Modèles installés sur le runtime de la station" })
  models(@Query("refresh") refresh?: string): Promise<AssistantModelList> {
    return this.assistant.models(refresh === "1" || refresh === "true");
  }

  @Post("copilot")
  @HttpCode(200)
  @RequirePermission("assistant:view")
  @ApiProduces("application/x-ndjson")
  @ApiOperation({
    summary: "Question au Copilot, réponse au fil de l'eau",
    description:
      "Corps : la question, les derniers messages, la page et le fuseau du poste — jamais les données : le serveur lit celles que le compte a le droit de lire. " +
      "Réponse : NDJSON, une ligne `CopilotStreamEvent` par événement — d'abord `layer1` (réponse chiffrée et blocs de la première couche) ; " +
      "si `layer1.answer.shortcut` est nul, le modèle suit : `start`, des `token`, puis `done` ou `error` (le poste garde alors la première couche). " +
      "`refused` si la garde écarte la question, sans rien lire. Deux demandes déjà en cours pour le compte : une ligne `error` suit `layer1`.",
  })
  @ApiResponse({ status: 200, description: "Flux NDJSON de `CopilotStreamEvent`.", schema: { $ref: "#/components/schemas/CopilotStreamEvent" } })
  @ApiResponse({ status: 400, description: "Question vide ou trop longue, message renvoyé invalide." })
  async copilot(@Body() dto: CopilotRequestDto, @CurrentUser() user: AuthUser, @Req() req: Request, @Res() res: Response): Promise<void> {
    const signal = clientGone(req, res);
    let opened = false;
    try {
      await this.copilotAnswers.ask(
        {
          question: dto.question,
          turns: dto.turns ?? [],
          lang: dto.lang ?? "fr",
          ...(dto.model ? { model: dto.model } : {}),
          ...(dto.path ? { path: dto.path } : {}),
          ...(dto.incidentId ? { incidentId: dto.incidentId.toUpperCase() } : {}),
          ...(dto.timeZone ? { timeZone: dto.timeZone } : {}),
        },
        user,
        caller(user),
        (event) => {
          if (!opened) {
            opened = true;
            res.status(200);
            res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            // Pas de mise en tampon par un relais (Traefik, nginx) : chaque ligne part tout de suite.
            res.setHeader("X-Accel-Buffering", "no");
            res.flushHeaders();
          }
          if (!res.writableEnded) res.write(`${JSON.stringify(event)}\n`);
        },
        signal,
      );
    } catch (err) {
      // Avant la première ligne, l'erreur devient une réponse HTTP ordinaire.
      if (!opened) return toHttp(err);
      if (!res.writableEnded) res.write(`${JSON.stringify({ type: "error", model: "", error: (err as Error).message, durationMs: 0 })}\n`);
    }
    if (!res.writableEnded) res.end();
  }

  @Post("incident-draft")
  @HttpCode(200)
  @RequirePermission("incidents:create")
  @ApiReturns("AssistantAnswer")
  @ApiOperation({ summary: "Brouillon d'incident : rédaction à partir des champs saisis, ou reformulation" })
  @ApiResponse({ status: 429, description: "Deux demandes à l'assistant sont déjà en cours pour ce compte." })
  async incidentDraft(@Body() dto: IncidentDraftRequestDto, @CurrentUser() user: AuthUser, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AssistantAnswer> {
    return this.assistant
      .answer(dto.mode === "paraphrase" ? "incident_paraphrase" : "incident_draft", dto.prompt, caller(user), clientGone(req, res))
      .catch(toHttp);
  }

  @Post("hospinet-summary")
  @HttpCode(200)
  @RequirePermission("hospinet:view")
  @ApiReturns("AssistantAnswer")
  @ApiOperation({ summary: "Synthèse de la situation hospitalière (Hospinet)" })
  @ApiResponse({ status: 429, description: "Deux demandes à l'assistant sont déjà en cours pour ce compte." })
  async hospinetSummary(@Body() dto: AssistantPromptDto, @CurrentUser() user: AuthUser, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AssistantAnswer> {
    return this.assistant.answer("hospinet_summary", dto.prompt, caller(user), clientGone(req, res)).catch(toHttp);
  }

  @Post("hospital-justification")
  @HttpCode(200)
  @RequirePermission("hospinet:view")
  @ApiReturns("AssistantAnswer")
  @ApiOperation({ summary: "Justification des trois établissements proposés pour une évacuation" })
  @ApiResponse({ status: 429, description: "Deux demandes à l'assistant sont déjà en cours pour ce compte." })
  async hospitalJustification(@Body() dto: AssistantPromptDto, @CurrentUser() user: AuthUser, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AssistantAnswer> {
    return this.assistant.answer("hospital_justification", dto.prompt, caller(user), clientGone(req, res)).catch(toHttp);
  }

  @Post("briefing-draft")
  @HttpCode(200)
  @RequirePermission("logbook:create")
  @ApiReturns("AssistantAnswer")
  @ApiOperation({ summary: "Rédaction d'un briefing : les mêmes faits, en phrases", description: "Six parties, chacune ouverte par une ligne « #1 » à « #6 » ; la réponse garde ces repères." })
  @ApiResponse({ status: 429, description: "Deux demandes à l'assistant sont déjà en cours pour ce compte." })
  async briefingDraft(@Body() dto: AssistantPromptDto, @CurrentUser() user: AuthUser, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AssistantAnswer> {
    return this.assistant.answer("briefing_draft", dto.prompt, caller(user), clientGone(req, res)).catch(toHttp);
  }

  // Un signal, pas un acte : répété à chaque ouverture de session, hors du journal d'audit.
  @Post("warm")
  @HttpCode(204)
  @SkipAudit()
  @RequirePermission("assistant:view")
  @ApiOperation({ summary: "Préchauffe le modèle de la station (rien n'attend ce préchauffage)" })
  warm(@Body() dto: WarmRequestDto): void {
    this.assistant.warm(dto.lang ?? "fr");
  }

  @Get("settings")
  @RequirePermission("settings:view")
  @ApiReturns("AssistantSettingsView")
  @ApiOperation({ summary: "Réglages de l'assistant pour la station (modèle, température, consigne du Copilot)" })
  settings(): AssistantSettingsView {
    return this.assistant.settingsView();
  }

  @Put("settings")
  @RequirePermission("settings:update")
  @ApiReturns("AssistantSettingsView")
  @ApiOperation({
    summary: "Modifier les réglages de l'assistant pour la station",
    description: "L'adresse du runtime n'est pas réglable ici : elle est fixée sur la station (`LLM_URL`).",
  })
  updateSettings(@Body() dto: UpdateAssistantSettingsDto, @CurrentUser() user: AuthUser): AssistantSettingsView {
    try {
      return this.assistant.updateSettings(dto, user.username);
    } catch (err) {
      return toHttp(err);
    }
  }
}
