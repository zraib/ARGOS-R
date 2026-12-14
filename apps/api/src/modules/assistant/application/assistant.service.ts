// ============================================================================
// IRIS — service de l'assistant : le seul chemin vers le modèle de langage
//
// AVANT. Chaque navigateur parlait lui-même au runtime (Ollama), par le relais
// `/llm` de Traefik : il choisissait le modèle, envoyait sa propre consigne, et
// le relais lui ouvrait TOUTE l'API d'Ollama — y compris télécharger ou
// effacer des modèles. Les calculs de fond (risques, situation) partaient de
// chaque poste : dix opérateurs, dix fois le même calcul.
//
// MAINTENANT. Le poste demande une tâche à l'API, sous sa session et ses
// droits. Ce service :
//   - choisit le modèle (réglage de la station, ou préférence d'un compte
//     autorisé parmi les modèles installés) ;
//   - place lui-même la consigne système de la tâche ;
//   - borne les demandes (tailles, deux en cours par compte, délai) ;
//   - donne la PRIORITÉ AUX OPÉRATEURS : le runtime sert un appel à la fois,
//     alors un calcul de fond en cours est interrompu dès qu'une question
//     arrive, et repart quand la voie est libre (mesuré quand le poste le
//     faisait seul : 26,9 s de premier mot derrière un calcul, 3,5 s sans).
// ============================================================================

import { Inject, Injectable, Logger } from "@nestjs/common";
import { AssistantError } from "@/modules/assistant/domain/errors";
import { COPILOT_REFUSAL, COPILOT_SYSTEM_PROMPT, copilotSystemPrompt, type AssistantLang } from "@/modules/assistant/domain/prompts";
import { detectInjection } from "@/modules/assistant/domain/guard";
import {
  applySettingsPatch,
  chooseModel,
  restoreSettings,
  sameModel,
  type AssistantSettings,
  type SettingsPatch,
} from "@/modules/assistant/domain/settings";
import {
  TASK_PROFILES,
  conversationProblem,
  type AssistantTask,
  type ConversationMessage,
  type ModelMessage,
} from "@/modules/assistant/domain/tasks";
import type {
  AssistantAnswer,
  AssistantModelList,
  AssistantSettingsView,
  AssistantStatus,
  AssistantStreamEvent,
} from "@/modules/assistant/domain/views";
import { LLM_RUNTIME, type LlmRuntime, type RuntimeChatResult, type RuntimeModel } from "@/modules/assistant/ports/llm-runtime.port";
import { ASSISTANT_SETTINGS_STORE, type AssistantSettingsStore } from "@/modules/assistant/ports/settings-store.port";
import { ASSISTANT_CONFIG, type AssistantConfig } from "@/modules/assistant/ports/assistant-config.port";

/** Durée de validité de la liste des modèles installés (et de l'état « en ligne »). */
const MODELS_TTL_MS = 20_000;
/** Un calcul de fond attend au plus ce délai que les opérateurs soient servis. */
const BACKGROUND_WAIT_MS = 120_000;

/** Ce qu'un appel du Copilot reçoit en plus de la conversation. */
export interface CopilotRequest {
  /** La question de l'opérateur, telle qu'elle figure dans le dernier message. */
  question: string;
  messages: ConversationMessage[];
  lang: AssistantLang;
  /** Modèle préféré du compte (pris en compte seulement s'il est autorisé à choisir). */
  model?: string;
}

/** Qui demande, et ce qu'il a le droit de faire de l'assistant. */
export interface Caller {
  username: string;
  canChooseModel: boolean;
}

/** Un calcul de fond : le modèle employé et le résultat brut. */
export interface BackgroundResult extends RuntimeChatResult {
  model: string;
}

@Injectable()
export class AssistantService {
  private readonly log = new Logger("Assistant");
  private settings: AssistantSettings;
  private installed: { at: number; models: RuntimeModel[] | null } | null = null;
  private loadingModels: Promise<RuntimeModel[] | null> | null = null;
  private readonly inFlight = new Map<string, number>();
  /** Questions d'opérateurs en cours : tant qu'il y en a, les calculs de fond attendent. */
  private operatorCalls = 0;
  /** Contrôleur du calcul de fond en cours — interrompu quand un opérateur demande. */
  private backgroundCtrl: AbortController | null = null;

  constructor(
    @Inject(LLM_RUNTIME) private readonly runtime: LlmRuntime,
    @Inject(ASSISTANT_SETTINGS_STORE) private readonly store: AssistantSettingsStore,
    @Inject(ASSISTANT_CONFIG) private readonly config: AssistantConfig,
  ) {
    this.settings = restoreSettings(store.load());
  }

  get enabled(): boolean {
    return this.runtime.kind !== "off";
  }

  // ---------------------------------------------------------------------------
  // Modèles et état
  // ---------------------------------------------------------------------------

  /** Modèles installés, relus au plus toutes les 20 s ; `null` si le runtime ne répond pas. */
  async installedModels(force = false): Promise<RuntimeModel[] | null> {
    if (!this.enabled) return null;
    if (!force && this.installed && Date.now() - this.installed.at < MODELS_TTL_MS) return this.installed.models;
    if (this.loadingModels) return this.loadingModels;
    this.loadingModels = this.runtime
      .listModels(AbortSignal.timeout(4_000))
      .then((models) => {
        this.installed = { at: Date.now(), models };
        return models;
      })
      .finally(() => {
        this.loadingModels = null;
      });
    return this.loadingModels;
  }

  /** Le modèle à employer pour un appel, et s'il remplace un modèle absent. */
  private async resolveModel(preferred?: string): Promise<{ model: string; fallback: boolean }> {
    const installed = await this.installedModels();
    return chooseModel({
      preferred,
      configured: this.settings.model,
      envDefault: this.config.defaultModel,
      installed: installed ? installed.map((m) => m.name) : null,
    });
  }

  async status(caller: { canChooseModel: boolean; canConfigure: boolean }): Promise<AssistantStatus> {
    const installed = await this.installedModels();
    const { model, fallback } = await this.resolveModel();
    return {
      enabled: this.enabled,
      provider: this.runtime.kind,
      providerLabel: this.runtime.label,
      online: installed !== null,
      model,
      configuredModel: this.settings.model || this.config.defaultModel,
      modelFallback: fallback,
      canChooseModel: caller.canChooseModel,
      canConfigure: caller.canConfigure,
      checkedAt: new Date(this.installed?.at ?? Date.now()).toISOString(),
    };
  }

  async models(force = false): Promise<AssistantModelList> {
    const installed = await this.installedModels(force);
    return {
      online: installed !== null,
      models: (installed ?? []).map((m) => ({ name: m.name, ...(m.sizeBytes !== undefined ? { sizeBytes: m.sizeBytes } : {}) })),
    };
  }

  // ---------------------------------------------------------------------------
  // Réglages de la station
  // ---------------------------------------------------------------------------

  settingsView(): AssistantSettingsView {
    const s = this.settings;
    return {
      provider: this.runtime.kind,
      providerLabel: this.runtime.label,
      endpoint: this.runtime.endpoint,
      model: s.model,
      defaultModel: this.config.defaultModel,
      temperature: s.temperature,
      systemPrompt: s.systemPrompt,
      defaultSystemPrompt: COPILOT_SYSTEM_PROMPT,
      timeoutMs: this.config.timeoutMs,
      ...(s.updatedAt ? { updatedAt: s.updatedAt } : {}),
      ...(s.updatedBy ? { updatedBy: s.updatedBy } : {}),
    };
  }

  updateSettings(patch: SettingsPatch, by: string): AssistantSettingsView {
    const res = applySettingsPatch(this.settings, patch, by, new Date());
    if ("error" in res) throw new AssistantError("invalid", res.error);
    const modelChanged = res.settings.model !== this.settings.model;
    this.settings = res.settings;
    this.store.save(this.settings);
    this.log.log(`réglages de l'assistant modifiés par ${by} (modèle « ${this.settings.model || this.config.defaultModel} »)`);
    // Un nouveau modèle est chargé tout de suite : la première question ne paie pas son chargement.
    if (modelChanged) this.warm();
    return this.settingsView();
  }

  /** Modèle préféré d'un compte : retenu seulement s'il peut choisir ET que le modèle est installé. */
  private async preferredModel(caller: Caller, model: string | undefined): Promise<string | undefined> {
    if (!caller.canChooseModel || !model) return undefined;
    const installed = await this.installedModels();
    return installed?.some((m) => sameModel(m.name, model)) ? model : undefined;
  }

  // ---------------------------------------------------------------------------
  // Appels des opérateurs
  // ---------------------------------------------------------------------------

  /** Réserve une place pour ce compte, ou refuse (deux demandes en cours au plus). */
  private acquire(username: string): () => void {
    const key = username.toLowerCase();
    const n = this.inFlight.get(key) ?? 0;
    if (n >= this.config.perUserConcurrency) {
      throw new AssistantError("busy", "Une demande à l'assistant est déjà en cours pour ce compte.");
    }
    this.inFlight.set(key, n + 1);
    this.operatorCalls++;
    // La question d'un opérateur passe avant tout calcul de fond.
    this.backgroundCtrl?.abort();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.operatorCalls--;
      const left = (this.inFlight.get(key) ?? 1) - 1;
      if (left <= 0) this.inFlight.delete(key);
      else this.inFlight.set(key, left);
    };
  }

  /** Un signal qui s'interrompt au premier de : l'appelant, le délai de la station. */
  private deadline(signal?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(this.config.timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  /**
   * Une tâche en un seul message (brouillon, synthèse Hospinet, justification) :
   * réponse complète, ou `ok: false` avec le motif — l'écran garde alors sa
   * réponse calculée sans modèle.
   */
  async answer(task: Exclude<AssistantTask, "copilot">, prompt: string, caller: Caller, signal?: AbortSignal): Promise<AssistantAnswer> {
    const profile = TASK_PROFILES[task];
    const problem = conversationProblem([{ role: "user", content: prompt }]);
    if (problem) throw new AssistantError("invalid", problem);
    const t0 = Date.now();
    const { model } = await this.resolveModel();
    if (!this.enabled) return { ok: false, text: "", model, error: "assistant désactivé sur cette station", durationMs: 0 };
    const release = this.acquire(caller.username);
    try {
      const res = await this.runtime.chat({
        model,
        messages: [
          { role: "system", content: profile.systemPrompt ?? "" },
          { role: "user", content: prompt },
        ],
        temperature: profile.temperature ?? this.settings.temperature,
        maxTokens: profile.maxTokens,
        signal: this.deadline(signal),
      });
      if (res.modelMissing) this.installed = null;
      return {
        ok: res.ok,
        text: res.ok ? res.text : "",
        model,
        ...(res.ok ? {} : { error: res.aborted ? "délai dépassé ou demande interrompue" : res.error ?? "échec" }),
        ...(res.stats ? { stats: res.stats } : {}),
        durationMs: Date.now() - t0,
      };
    } finally {
      release();
    }
  }

  /**
   * Le Copilot, au fil de l'eau. `emit` reçoit chaque événement du flux ; la
   * promesse se résout quand le flux est fini (sur `done`, `error` ou `refused`).
   */
  async copilot(req: CopilotRequest, caller: Caller, emit: (e: AssistantStreamEvent) => void, signal?: AbortSignal): Promise<void> {
    const problem = conversationProblem(req.messages);
    if (problem) throw new AssistantError("invalid", problem);
    const question = req.question.trim();
    const last = req.messages[req.messages.length - 1].content;
    if (!question) throw new AssistantError("invalid", "La question est vide.");
    if (!last.includes(question)) throw new AssistantError("invalid", "La question ne figure pas dans le dernier message.");
    // La garde d'abord : une tentative de détournement ne coûte aucun appel.
    if (TASK_PROFILES.copilot.guardInput && detectInjection(question)) {
      emit({ type: "refused", text: COPILOT_REFUSAL });
      return;
    }
    const t0 = Date.now();
    const { model } = await this.resolveModel(await this.preferredModel(caller, req.model));
    if (!this.enabled) {
      emit({ type: "error", model, error: "assistant désactivé sur cette station", durationMs: 0 });
      return;
    }
    const release = this.acquire(caller.username);
    try {
      emit({ type: "start", model });
      const messages: ModelMessage[] = [{ role: "system", content: copilotSystemPrompt(req.lang, this.settings.systemPrompt) }, ...req.messages];
      const timeout = AbortSignal.timeout(this.config.timeoutMs);
      const res = await this.runtime.stream(
        {
          model,
          messages,
          temperature: this.settings.temperature,
          maxTokens: TASK_PROFILES.copilot.maxTokens,
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        },
        (delta) => emit({ type: "token", text: delta }),
      );
      const durationMs = Date.now() - t0;
      if (res.modelMissing) this.installed = null;
      if (res.ok) emit({ type: "done", model, durationMs, ...(res.stats ? { stats: res.stats } : {}) });
      else
        emit({
          type: "error",
          model,
          error: res.aborted ? "délai dépassé ou demande interrompue" : res.error ?? "échec",
          durationMs,
          ...(timeout.aborted ? { timeout: true } : {}),
        });
    } finally {
      release();
    }
  }

  /**
   * Charge le modèle de la station et met la consigne du Copilot en cache
   * (premier appel à froid mesuré à ~80 s pour un modèle de 20 Go). Rien
   * n'attend ce préchauffage ; il ne passe jamais devant une question.
   */
  warm(lang: AssistantLang = "fr"): void {
    if (!this.enabled || this.runtime.kind !== "ollama") return;
    void (async () => {
      const { model } = await this.resolveModel();
      await this.runtime.warm(model, copilotSystemPrompt(lang, this.settings.systemPrompt), AbortSignal.timeout(180_000));
    })().catch(() => {
      /* commodité : un échec ne casse rien */
    });
  }

  // ---------------------------------------------------------------------------
  // Calculs de fond (prédictions de risques, conscience situationnelle)
  // ---------------------------------------------------------------------------

  /**
   * Un appel de fond, qui cède la place aux opérateurs : il attend qu'aucune
   * question ne soit en cours, puis part ; une question qui arrive pendant
   * l'appel l'interrompt (`aborted`), à l'appelant de le relancer plus tard.
   */
  async background(systemPrompt: string, userPrompt: string, maxTokens: number): Promise<BackgroundResult> {
    const { model } = await this.resolveModel();
    if (!this.enabled) return { ok: false, text: "", model, error: "assistant désactivé sur cette station" };
    const limit = Date.now() + BACKGROUND_WAIT_MS;
    while ((this.operatorCalls > 0 || this.backgroundCtrl) && Date.now() < limit) {
      await new Promise((r) => setTimeout(r, 400));
    }
    if (this.operatorCalls > 0 || this.backgroundCtrl) return { ok: false, text: "", model, aborted: true, error: "voie occupée" };
    const ctrl = new AbortController();
    this.backgroundCtrl = ctrl;
    try {
      const res = await this.runtime.chat({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: this.settings.temperature,
        maxTokens,
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(this.config.timeoutMs)]),
      });
      if (res.modelMissing) this.installed = null;
      // Interrompu par une question : ce n'est pas un échec du modèle, l'appelant
      // relancera. Le délai dépassé, lui, en est un.
      const preempted = ctrl.signal.aborted;
      return { ...res, model, aborted: preempted, ...(res.aborted && !preempted ? { error: "délai dépassé" } : {}) };
    } finally {
      if (this.backgroundCtrl === ctrl) this.backgroundCtrl = null;
    }
  }

  /** Vrai tant qu'une question d'opérateur est en cours (pour les tests et la planification). */
  get busyWithOperators(): boolean {
    return this.operatorCalls > 0;
  }
}
