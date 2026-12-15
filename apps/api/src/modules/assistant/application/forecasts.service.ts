// ============================================================================
// IRIS — prédictions de risques et conscience situationnelle, calculées une
// fois pour tous les postes
//
// AVANT. Après chaque chargement des données, CHAQUE navigateur envoyait deux
// calculs au modèle (risques, puis situation) — même ceux dont l'écran ne
// montrait ni l'un ni l'autre. Dix postes ouverts : vingt appels identiques en
// file devant la question d'un opérateur.
//
// MAINTENANT. Le serveur calcule à la demande d'un écran qui les montre, une
// fois par état des données (empreinte des incidents, unités, hôpitaux,
// matériel), et garde le résultat :
//   - la lecture répond TOUT DE SUITE : le résultat du modèle s'il est à jour,
//     sinon celui du moteur de règles, avec `pending: true` si le modèle est
//     en train de calculer ;
//   - quand le modèle a fini, les postes connectés en sont avertis (flux temps
//     réel, `forecasts`) et relisent ;
//   - un échec du modèle (runtime arrêté, réponse illisible) n'est retenté
//     qu'après deux minutes pour le même état : on ne martèle pas un runtime
//     absent.
// Les calculs de fond cèdent la voie aux questions des opérateurs (voir
// `AssistantService.background`).
// ============================================================================

import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { RiskService } from "@/modules/domain/risk.service";
import type { RiskContext, RiskPrediction } from "@/modules/domain/risk.types";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { AssistantService } from "@/modules/assistant/application/assistant.service";
import { RISK_FORECAST_PROMPT, SITUATION_PROMPT } from "@/modules/assistant/domain/prompts";
import { parseRiskForecast, riskForecastPrompt } from "@/modules/assistant/forecasts/risk-forecast";
import { computeSituationalAwarenessFallback, parseSituation, situationPrompt } from "@/modules/assistant/forecasts/situation";
import type { SituationalAwareness } from "@/modules/assistant/forecasts/situation.types";

/** Un échec du modèle n'est retenté, pour le même état des données, qu'après ce délai. */
const RETRY_AFTER_FAILURE_MS = 120_000;
/** Une préemption par un opérateur est relancée après ce délai. */
const RETRY_AFTER_PREEMPTION_MS = 3_000;

/** Les délais du moteur de règles partent de l'heure du calcul : on le refait au-delà de cet âge. */
const RULES_MAX_AGE_MS = 10 * 60_000;

/** Origine d'un résultat : le modèle de langage, ou le moteur de règles. */
export type ForecastOrigin = "ai_model" | "deterministic";

/** Prédictions de risques, telles qu'un écran les lit. */
export interface RiskForecast {
  predictions: RiskPrediction[];
  origin: ForecastOrigin;
  /** Modèle qui a produit les prédictions (origine `ai_model`). */
  model?: string;
  /** Pourquoi le modèle n'a pas servi (runtime injoignable, réponse illisible…). */
  error?: string;
  /** Le modèle calcule pour l'état actuel des données : relire un peu plus tard. */
  pending: boolean;
  /** Horodatage du résultat (ISO 8601). */
  computedAt: string;
}

/** Conscience situationnelle, telle qu'un écran la lit. */
export interface SituationForecast {
  awareness: SituationalAwareness;
  origin: ForecastOrigin;
  model?: string;
  error?: string;
  pending: boolean;
  computedAt: string;
}

/** Réponse à une demande de recalcul. */
export interface ForecastRefresh {
  /** Le modèle va recalculer (faux si l'assistant est désactivé sur la station). */
  pending: boolean;
}

interface AiResult<T> {
  signature: string;
  value: T;
  model: string;
  at: number;
}

interface Failure {
  signature: string;
  error: string;
  at: number;
}

@Injectable()
export class ForecastsService {
  private readonly log = new Logger("Forecasts");
  private risk: AiResult<RiskPrediction[]> | null = null;
  private situation: AiResult<SituationalAwareness> | null = null;
  private riskFailure: Failure | null = null;
  private situationFailure: Failure | null = null;
  /** Moteur de règles de la situation, gardé par état et dix minutes au plus (`RULES_MAX_AGE_MS`). */
  private situationRules: { signature: string; value: SituationalAwareness } | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private retryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly domain: DomainService,
    private readonly riskRules: RiskService,
    private readonly assistant: AssistantService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  // ---------------------------------------------------------------------------
  // Lectures
  // ---------------------------------------------------------------------------

  riskForecast(): RiskForecast {
    const signature = this.signature();
    if (this.risk?.signature === signature) {
      return {
        predictions: this.risk.value,
        origin: "ai_model",
        model: this.risk.model,
        pending: false,
        computedAt: new Date(this.risk.at).toISOString(),
      };
    }
    const rules = this.riskRules.predictions();
    const failure = this.riskFailure?.signature === signature ? this.riskFailure : null;
    const pending = this.wantsModel(failure);
    if (pending) this.schedule();
    return {
      predictions: rules.predictions.map((p) => ({ ...p, origin: "deterministic" as const })),
      origin: "deterministic",
      ...(failure ? { error: failure.error } : {}),
      pending,
      computedAt: rules.computedAt,
    };
  }

  situationForecast(): SituationForecast {
    const signature = this.signature();
    if (this.situation?.signature === signature) {
      const { predictions, risquesProchaines } = this.rulesSituation(signature);
      return {
        // Les chiffres viennent des règles, recalculés à l'heure de la lecture :
        // ceux gardés avec la synthèse annonçaient des heures déjà passées.
        awareness: { ...this.situation.value, predictions, risquesProchaines },
        origin: "ai_model",
        model: this.situation.model,
        pending: false,
        computedAt: new Date(this.situation.at).toISOString(),
      };
    }
    const rules = this.rulesSituation(signature);
    const failure = this.situationFailure?.signature === signature ? this.situationFailure : null;
    const pending = this.wantsModel(failure);
    if (pending) this.schedule();
    return {
      awareness: rules,
      origin: "deterministic",
      ...(failure ? { error: failure.error } : {}),
      pending,
      computedAt: new Date(rules.generatedAt).toISOString(),
    };
  }

  /**
   * « Actualiser » : on oublie les résultats et les échecs, et le modèle
   * recalcule même si les données n'ont pas changé (il a pu revenir depuis).
   */
  refresh(): ForecastRefresh {
    this.risk = null;
    this.situation = null;
    this.riskFailure = null;
    this.situationFailure = null;
    const pending = this.assistant.enabled;
    if (pending) this.schedule();
    return { pending };
  }

  // ---------------------------------------------------------------------------
  // Calcul de fond
  // ---------------------------------------------------------------------------

  /** Le modèle doit-il (re)calculer pour cet état ? Pas s'il vient d'échouer dessus. */
  private wantsModel(failure: Failure | null): boolean {
    if (!this.assistant.enabled) return false;
    return !failure || Date.now() - failure.at >= RETRY_AFTER_FAILURE_MS;
  }

  /** Lance un calcul, ou en demande un second si un calcul est déjà en cours. */
  private schedule(): void {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.run()
      .catch((e: unknown) => this.log.warn(`calcul des prévisions interrompu : ${(e as Error).message}`))
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.schedule();
        }
      });
  }

  /** Les deux calculs, en série : le runtime sert un appel à la fois. */
  private async run(): Promise<void> {
    let changed = false;
    let preempted = false;

    const signature = this.signature();
    if (this.risk?.signature !== signature && this.wantsModel(this.riskFailure?.signature === signature ? this.riskFailure : null)) {
      const ctx = this.riskContext();
      const now = Date.now();
      const res = await this.assistant.background(RISK_FORECAST_PROMPT, riskForecastPrompt(ctx), 2_000);
      if (res.aborted) preempted = true;
      else {
        const parsed = res.ok ? parseRiskForecast(res.text, ctx, now, res.model) : null;
        if (parsed) {
          this.risk = { signature, value: parsed, model: res.model, at: now };
          this.riskFailure = null;
          changed = true;
        } else {
          const error = res.ok ? "aucune prédiction valide dans la réponse du modèle" : res.error ?? "échec du modèle";
          this.riskFailure = { signature, error, at: Date.now() };
          this.log.warn(`prédictions de risques : ${error} — moteur de règles conservé`);
        }
      }
    }

    const sig2 = this.signature();
    if (!preempted && this.situation?.signature !== sig2 && this.wantsModel(this.situationFailure?.signature === sig2 ? this.situationFailure : null)) {
      const input = this.situationInput();
      const rules = this.rulesSituation(sig2);
      const res = await this.assistant.background(SITUATION_PROMPT, situationPrompt(input), 1_600);
      if (res.aborted) preempted = true;
      else {
        const parsed = res.ok ? parseSituation(res.text, rules, res.model) : null;
        if (parsed) {
          this.situation = { signature: sig2, value: parsed, model: res.model, at: Date.now() };
          this.situationFailure = null;
          changed = true;
        } else {
          const error = res.ok ? "réponse du modèle illisible" : res.error ?? "échec du modèle";
          this.situationFailure = { signature: sig2, error, at: Date.now() };
          this.log.warn(`conscience situationnelle : ${error} — moteur de règles conservé`);
        }
      }
    }

    // Les postes relisent : un résultat du modèle est arrivé, ou il a échoué
    // (leur `pending` doit s'éteindre).
    this.realtime?.emit({ kind: "forecasts" });
    if (changed) this.log.log("prévisions recalculées par le modèle");
    // Interrompu par un opérateur : on reprend une fois la voie libre.
    if (preempted && !this.retryTimer) {
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.schedule();
      }, RETRY_AFTER_PREEMPTION_MS);
      this.retryTimer.unref?.();
    }
  }

  // ---------------------------------------------------------------------------
  // Entrées
  // ---------------------------------------------------------------------------

  private riskContext(): RiskContext {
    return {
      incidents: this.domain.listIncidents(),
      // Un établissement qui n'a rien déclaré ne pèse pas dans les prédictions.
      hospitals: this.domain.listHospitals().filter((h) => h.reportedAt),
      units: this.domain.listUnits(),
      dashStats: this.domain.stats(),
    };
  }

  private situationInput() {
    return {
      incidents: this.domain.listIncidents(),
      hospitals: this.domain.listHospitals(),
      units: this.domain.listUnits(),
      dashStats: this.domain.stats(),
      equipment: this.domain.listEquipment(),
    };
  }

  private rulesSituation(signature: string): SituationalAwareness {
    const garde = this.situationRules;
    if (garde?.signature === signature && Date.now() - garde.value.generatedAt < RULES_MAX_AGE_MS) return garde.value;
    const value = computeSituationalAwarenessFallback(this.situationInput());
    this.situationRules = { signature, value };
    return value;
  }

  /** Empreinte de ce qui, s'il change, change les prévisions. */
  private signature(): string {
    const inc = this.domain
      .listIncidents()
      .map((i) => `${i.id}:${i.st}:${i.sev}:${i.archived ? 1 : 0}`)
      .join("|");
    const units = this.domain
      .listUnits()
      .map((u) => `${u.id}:${u.dispo}:${u.readiness}`)
      .join("|");
    const hosp = this.domain
      .listHospitals()
      .map((h) => `${h.id}:${h.occ}:${h.lits}:${h.reaOcc ?? 0}:${h.reportedAt ?? ""}`)
      .join("|");
    const equip = this.domain
      .listEquipment()
      .map((e) => `${e.id}:${e.stock}:${e.cond}`)
      .join("|");
    return `${inc}#${units}#${hosp}#${equip}`;
  }
}
