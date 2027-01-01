// ============================================================================
// IRIS — ce que l'assistant sait faire, tâche par tâche
//
// Un poste ne demande plus « envoie ces messages au modèle » : il demande une
// TÂCHE (répondre au Copilot, rédiger un brouillon d'incident…). Le serveur en
// tire la consigne système, le droit exigé, la température et la longueur de
// réponse. Une tâche inconnue est refusée avant tout appel.
// ============================================================================

import {
  BRIEFING_DRAFT_PROMPT,
  HOSPINET_SUMMARY_PROMPT,
  HOSPITAL_JUSTIFICATION_PROMPT,
  INCIDENT_DRAFT_PROMPT,
  INCIDENT_PARAPHRASE_PROMPT,
} from "@/modules/assistant/domain/prompts";

/** Les tâches qu'un poste peut demander. */
export const ASSISTANT_TASKS = [
  /** Le Copilot : une question de l'opérateur sur les données qu'il voit. */
  "copilot",
  /** Brouillon d'incident à partir des mots-clés de l'opérateur. */
  "incident_draft",
  /** Reformulation du titre et/ou de la description d'un brouillon. */
  "incident_paraphrase",
  /** Synthèse du réseau hospitalier. */
  "hospinet_summary",
  /** Justification du classement des hôpitaux (affecteur). */
  "hospital_justification",
  /** Rédaction d'un briefing calculé ou repris à la main. */
  "briefing_draft",
] as const;

export type AssistantTask = (typeof ASSISTANT_TASKS)[number];

/** Une permission, sous la forme `fonctionnalité:action` (le domaine n'importe pas la matrice). */
export type PermissionLike = `${string}:${string}`;

export interface TaskProfile {
  /** Droit que l'appelant doit détenir pour cette tâche. */
  permission: PermissionLike;
  /** Consigne système fixe ; `null` pour le Copilot, dont la consigne dépend des réglages et de la langue. */
  systemPrompt: string | null;
  /** Température propre à la tâche ; absente = celle des réglages de la station. */
  temperature?: number;
  /** Plafond de jetons générés. */
  maxTokens: number;
  /** La garde d'entrée s'applique au dernier message de l'opérateur. */
  guardInput: boolean;
}

/**
 * Le profil de chaque tâche. Les droits sont ceux des écrans qui la
 * déclenchent : le Copilot demande `assistant:view`, le brouillon la
 * déclaration d'incident, Hospinet sa lecture, le briefing la main courante.
 */
export const TASK_PROFILES: Record<AssistantTask, TaskProfile> = {
  copilot: { permission: "assistant:view", systemPrompt: null, maxTokens: 900, guardInput: true },
  incident_draft: { permission: "incidents:create", systemPrompt: INCIDENT_DRAFT_PROMPT, temperature: 0.3, maxTokens: 600, guardInput: false },
  incident_paraphrase: { permission: "incidents:create", systemPrompt: INCIDENT_PARAPHRASE_PROMPT, temperature: 0.4, maxTokens: 600, guardInput: false },
  hospinet_summary: { permission: "hospinet:view", systemPrompt: HOSPINET_SUMMARY_PROMPT, maxTokens: 600, guardInput: false },
  hospital_justification: { permission: "hospinet:view", systemPrompt: HOSPITAL_JUSTIFICATION_PROMPT, maxTokens: 700, guardInput: false },
  briefing_draft: { permission: "logbook:create", systemPrompt: BRIEFING_DRAFT_PROMPT, temperature: 0.2, maxTokens: 1_800, guardInput: false },
};

/** Un message de la conversation, tel que le poste l'envoie : jamais de rôle `system`. */
export interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

/** Un message tel que le runtime le reçoit. */
export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Bornes d'une demande : assez pour le plus gros contexte du Copilot, pas pour s'en servir d'entrepôt. */
export const LIMITS = {
  /** Messages par demande (historique compris). */
  messages: 24,
  /** Caractères par message. */
  messageChars: 40_000,
  /** Caractères pour l'ensemble de la demande. */
  totalChars: 90_000,
} as const;

/** Vérifie la forme d'une conversation ; rend le motif du refus, ou `null`. */
export function conversationProblem(messages: readonly ConversationMessage[]): string | null {
  if (messages.length === 0) return "La demande ne contient aucun message.";
  if (messages.length > LIMITS.messages) return `Au plus ${LIMITS.messages} messages par demande.`;
  if (messages[messages.length - 1].role !== "user") return "Le dernier message doit être celui de l'opérateur.";
  let total = 0;
  for (const m of messages) {
    if (m.content.length > LIMITS.messageChars) return `Un message dépasse ${LIMITS.messageChars} caractères.`;
    total += m.content.length;
  }
  if (total > LIMITS.totalChars) return `La demande dépasse ${LIMITS.totalChars} caractères.`;
  return null;
}
