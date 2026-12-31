// ============================================================================
// IRIS — Copilot · première couche, côté serveur
//
// La question de l'opérateur est d'abord LUE ici, sur les données que son
// compte a le droit de lire : rattachement à la conversation (l'incident dont
// on parlait), intention, réponse chiffrée et blocs structurés. Le modèle de
// langage ne vient qu'ensuite, et seulement si la lecture ne suffit pas.
//
// Ce dossier est PUR : ni Nest, ni réseau, ni horloge du système hors de
// `clock.ts`. Les données arrivent toutes prêtes (`CopilotData`), lues par
// l'adaptateur du module sous les droits du compte (ADR 0030).
// ============================================================================

import { inZone } from "./clock";
import { layer1Shortcut, structuredBlocks, type Layer1Shortcut, type CopilotBlocks } from "./blocks";
import { enrichFromHistory } from "./enrich";
import { buildLlmHistory, type LlmMessage } from "./history";
import { buildLlmUserMessage } from "./prompt";
import { interpret } from "./router";
import {
  buildOrsecBoard,
  type AlertLevel,
  type Analytics,
  type DashStats,
  type EquipItem,
  type Hospital,
  type Incident,
  type OrsecBoardView,
  type RiskPrediction,
  type SeismicEvent,
  type Shelter,
  type TransportMovement,
  type Unit,
  withDeclaredLabel,
} from "./sources";
import type { AiAnswer, AiContext, AiIntent, AiSuggestion } from "./types";

export { DEFAULT_TIME_ZONE, readTimeZone } from "./clock";
export type { Layer1Shortcut, CopilotBlocks } from "./blocks";
export type { LlmMessage } from "./history";
export type * from "./types";

/** Langue de la réponse du modèle (les textes de la première couche restent en français). */
export type CopilotLang = "fr" | "en" | "ar";

/** Un message déjà échangé, tel que le poste le renvoie avec la question. */
export interface CopilotTurn {
  role: "user" | "assistant";
  text: string;
  /** Ce que la première couche avait lu pour cette réponse (« détail INC-2616 »…). */
  layer1?: string;
  /** Réponse de refus de la garde : jamais rejouée au modèle. */
  refused?: boolean;
}

/** Une question, avec ce que le poste sait de l'écran. */
export interface CopilotQuestion {
  question: string;
  /** Les derniers messages de la conversation, du plus ancien au plus récent. */
  turns: readonly CopilotTurn[];
  /** Page ouverte sur le poste (`/operations/incidents/INC-2616`…). */
  path?: string;
  /** Incident sélectionné sur la carte. */
  incidentId?: string;
  /** Fuseau du poste : « aujourd'hui » et les heures se lisent à son heure. */
  timeZone?: string;
  lang: CopilotLang;
}

/**
 * Les données d'un compte, chacune lue sous son droit : une liste fermée au
 * rôle arrive vide (ou `null`), exactement comme le poste la voyait.
 */
export interface CopilotData {
  incidents: Incident[];
  units: Unit[];
  hospitals: Hospital[];
  shelters: Shelter[];
  movements: TransportMovement[];
  equipment: EquipItem[];
  quakes: SeismicEvent[];
  dashStats: DashStats | null;
  alertLevel: AlertLevel["level"];
  orsecBoard: OrsecBoardView | null;
  riskPredictions: RiskPrediction[];
  analytics: Analytics | null;
}

/** Ce que la première couche rend au poste, avant tout appel au modèle. */
export interface CopilotLayer1 {
  /** L'intention reconnue (`unknown` si la question n'a pas été comprise). */
  intent: AiIntent;
  /** Ce qui a été lu, en clair (transparence). */
  layer1: string;
  /** La réponse chiffrée ; c'est elle qui s'affiche si le modèle ne répond pas. */
  text: string;
  suggestions?: (string | AiSuggestion)[];
  /** Les blocs structurés à monter sous la réponse (aucun sur une intention incomprise). */
  blocks: CopilotBlocks;
  /** Non nul : la première couche suffit, le modèle n'est pas consulté. */
  shortcut: Layer1Shortcut | null;
  /** L'incident auquel la question a été rattachée, s'il y en a un. */
  incidentId?: string;
}

/** Le résultat de la lecture : la réponse de la première couche et, sauf raccourci, la conversation pour le modèle. */
export interface Layer1Run {
  answer: CopilotLayer1;
  /** La question telle que la première couche l'a comprise (complétée par la conversation). */
  query: string;
  /** Historique puis message de l'opérateur, données comprises ; vide quand la première couche suffit. */
  messages: LlmMessage[];
}

/** Le contexte de lecture : les données du compte, l'écran, l'incident visé. */
function contextOf(data: CopilotData, q: CopilotQuestion, targetIncidentId: string | undefined): AiContext {
  const pathIncident = q.path?.match(/\/incidents\/(INC-\d+)/i)?.[1]?.toUpperCase();
  return {
    incidents: data.incidents.map(withDeclaredLabel),
    movements: data.movements,
    units: data.units,
    hospitals: data.hospitals,
    quakes: data.quakes,
    dashStats: data.dashStats,
    equipment: data.equipment,
    orsec: buildOrsecBoard({
      alertLevel: data.alertLevel,
      dashStats: data.dashStats,
      incidents: data.incidents,
      units: data.units,
      hospitals: data.hospitals,
      shelters: data.shelters,
      movements: data.movements,
      board: data.orsecBoard,
    }),
    currentPath: q.path,
    currentIncidentId: targetIncidentId || pathIncident || q.incidentId || undefined,
    riskPredictions: data.riskPredictions,
    analytics: data.analytics,
  };
}

/**
 * Lit une question : rattachement à la conversation, intention, réponse et
 * blocs, puis — si la première couche ne suffit pas — la conversation à
 * montrer au modèle. Tout se calcule à l'heure du poste (`timeZone`).
 */
export function runLayer1(q: CopilotQuestion, data: CopilotData): Layer1Run {
  return inZone(q.timeZone ?? "", () => {
    const enriched = enrichFromHistory(q.question, [...q.turns]);
    const ctx = contextOf(data, q, enriched.targetIncidentId);
    const answer = interpret(enriched.query, ctx);
    const shortcut = layer1Shortcut(answer);
    const view: CopilotLayer1 = {
      intent: answer.intent,
      layer1: answer.layer1,
      text: answer.text,
      ...(answer.suggestions?.length ? { suggestions: answer.suggestions } : {}),
      // Salutations : ni tableau ni chiffres sous la réponse.
      blocks: shortcut === "social" ? {} : structuredBlocks(answer),
      shortcut,
      ...(ctx.currentIncidentId ? { incidentId: ctx.currentIncidentId } : {}),
    };
    if (shortcut) return { answer: view, query: enriched.query, messages: [] };
    // Les prédictions de risque voyagent HORS du JSON de données : le
    // constructeur d'invite les rend en contexte naturel.
    const withRisk = answer as AiAnswer & { _riskCtx?: RiskPrediction[] };
    withRisk._riskCtx = data.riskPredictions;
    const messages: LlmMessage[] = [
      ...buildLlmHistory([...q.turns]),
      { role: "user", content: buildLlmUserMessage(enriched.query, withRisk, q.lang, ctx) },
    ];
    return { answer: view, query: enriched.query, messages };
  });
}
