// ============================================================================
// lib/ai/copilot/answer.ts — la réponse de la première couche, vue du poste
//
// La première couche du Copilot (lecture de la question sur les données du
// compte) tourne sur le serveur depuis l'ADR 0030 : le poste reçoit sa réponse
// chiffrée et ses blocs dans l'événement `layer1` du flux, avec les formes du
// contrat de l'API. Ce fichier les nomme pour le journal et les blocs ; aucun
// chiffre n'est recalculé ici.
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
