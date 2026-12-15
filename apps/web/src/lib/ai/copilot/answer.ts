// ============================================================================
// lib/ai/copilot/answer.ts — la réponse de la première couche, vue du poste
//
// La première couche du Copilot (lecture de la question sur les données du
// compte) tourne sur le serveur depuis l'ADR 0030 : le poste reçoit sa réponse
// chiffrée et ses blocs dans l'événement `layer1` du flux, avec les formes du
// contrat de l'API. Ce fichier les nomme pour le journal et les blocs, et
// garde les deux petits calculs d'affichage des lignes d'hôpital.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type S = components["schemas"];

export type CopilotLayer1 = S["CopilotLayer1"];
export type CopilotStreamEvent = S["CopilotStreamEvent"];
export type CopilotBlocks = S["CopilotBlocks"];
export type Layer1Shortcut = NonNullable<CopilotLayer1["shortcut"]>;
export type AiIntent = S["AiIntent"];
export type AiUnitResult = S["AiUnitResult"];
export type AiIncidentRow = S["AiIncidentRow"];
export type AiHospitalRow = S["AiHospitalRow"];
export type AiTopEquip = S["AiTopEquip"];
export type AiAnswerStats = S["AiAnswerStats"];
export type AiCrossBlock = S["AiCrossBlock"];
export type AiSuggestion = S["AiSuggestion"];

/** Lits libres d'une ligne déclarée ; `null` sans déclaration. */
export function rowFreeBeds(h: Pick<AiHospitalRow, "occPct" | "lits">): number | null {
  return h.occPct === null || h.occPct === undefined ? null : Math.max(0, h.lits - Math.round((h.occPct * h.lits) / 100));
}

/** Lits de réanimation libres d'une ligne déclarée ; `null` sans déclaration. */
export function rowFreeIcu(h: Pick<AiHospitalRow, "icuPct" | "rea">): number | null {
  return h.icuPct === null || h.icuPct === undefined ? null : Math.max(0, h.rea - Math.round((h.icuPct * h.rea) / 100));
}
