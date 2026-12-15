// ============================================================================
// IRIS — le Copilot, de la question à la réponse
//
// AVANT (ADR 0017). Le navigateur lisait lui-même la question (première
// couche) sur les données de son magasin, construisait le message du modèle —
// données comprises — et l'envoyait à `/assistant/copilot`. Le serveur ne
// voyait qu'un texte : il ne pouvait ni vérifier que les données étaient
// celles que le compte lit, ni servir un autre poste que le navigateur.
//
// MAINTENANT (ADR 0030). Le poste envoie la question, les derniers échanges,
// sa page et son fuseau. Le serveur :
//   1. passe la question à la garde (une tentative de détournement est
//      refusée sans rien lire) ;
//   2. lit les données que le compte a le droit de lire ;
//   3. lit la question (première couche) et envoie tout de suite sa réponse
//      chiffrée et ses blocs — événement `layer1` ;
//   4. si la première couche ne suffit pas, construit lui-même le message du
//      modèle et le fait répondre au fil de l'eau (`start`, `token`, `done`).
// Si le modèle ne répond pas, le poste garde la réponse de la première couche.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { AssistantError } from "@/modules/assistant/domain/errors";
import { COPILOT_REFUSAL } from "@/modules/assistant/domain/prompts";
import { detectInjection } from "@/modules/assistant/domain/guard";
import { TASK_PROFILES } from "@/modules/assistant/domain/tasks";
import type { AssistantStreamEvent } from "@/modules/assistant/domain/views";
import { runLayer1, type CopilotLang, type CopilotLayer1, type CopilotTurn } from "@/modules/assistant/copilot";
import { COPILOT_DATA, type CopilotDataSource, type CopilotViewer } from "@/modules/assistant/ports/copilot-data.port";
import { AssistantService, type Caller } from "@/modules/assistant/application/assistant.service";

/** Messages déjà échangés que le poste renvoie avec la question (la première couche en relit 15). */
export const MAX_TURNS_SENT = 15;
/** Caractères gardés par message renvoyé. */
export const MAX_TURN_CHARS = 4_000;

/**
 * Un événement du flux du Copilot (une ligne NDJSON de `POST /assistant/copilot`) :
 * ceux du modèle, précédés de `layer1`, la réponse de la première couche.
 * Quand `layer1.answer.shortcut` n'est pas nul, le flux s'arrête là.
 */
export type CopilotStreamEvent = AssistantStreamEvent | { type: "layer1"; answer: CopilotLayer1 };

/** Une question au Copilot, telle que le poste l'envoie. */
export interface CopilotAsk {
  question: string;
  turns?: CopilotTurn[];
  lang: CopilotLang;
  /** Modèle préféré du compte (pris en compte seulement s'il est autorisé à choisir). */
  model?: string;
  /** Page ouverte sur le poste. */
  path?: string;
  /** Incident sélectionné sur la carte. */
  incidentId?: string;
  /** Fuseau IANA du poste (`Africa/Casablanca` si absent ou inconnu). */
  timeZone?: string;
}

@Injectable()
export class CopilotService {
  constructor(
    private readonly assistant: AssistantService,
    @Inject(COPILOT_DATA) private readonly data: CopilotDataSource,
  ) {}

  /**
   * Répond à une question : `emit` reçoit chaque événement du flux ; la
   * promesse se résout quand le flux est fini.
   */
  async ask(req: CopilotAsk, viewer: CopilotViewer, caller: Caller, emit: (e: CopilotStreamEvent) => void, signal?: AbortSignal): Promise<void> {
    const question = req.question.trim();
    if (!question) throw new AssistantError("invalid", "La question est vide.");
    // La garde d'abord : une tentative de détournement ne lit rien et ne coûte aucun appel.
    if (TASK_PROFILES.copilot.guardInput && detectInjection(question)) {
      emit({ type: "refused", text: COPILOT_REFUSAL });
      return;
    }
    const turns = (req.turns ?? []).slice(-MAX_TURNS_SENT).map((t) => ({ ...t, text: t.text.slice(0, MAX_TURN_CHARS) }));
    const data = await this.data.read(viewer);
    const run = runLayer1(
      { question, turns, lang: req.lang, path: req.path, incidentId: req.incidentId, timeZone: req.timeZone },
      data,
    );
    emit({ type: "layer1", answer: run.answer });
    if (run.answer.shortcut) return;
    await this.assistant.copilot({ messages: run.messages, lang: req.lang, ...(req.model ? { model: req.model } : {}) }, caller, emit, signal);
  }
}
