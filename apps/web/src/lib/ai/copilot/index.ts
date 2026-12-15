// Façade de l'orchestration du Copilot : conversation renvoyée, réponse de la première couche, tour de parole.
export { purgeLog, turnsFromLog, PURGE_ABOVE, PURGE_KEEP, type LogEntryLike } from "./history";
export type { CopilotLayer1, CopilotBlocks, Layer1Shortcut } from "./answer";
export { runLlmTurn, llmTimeoutMs, measureLabel, RENDU_MS, type TurnOutcome, type TurnOptions, type TurnRequest } from "./turn";
