// ============================================================================
// IRIS — port des données que lit le Copilot
//
// La première couche du Copilot lit les incidents, les unités, les hôpitaux…
// Elle les lit SOUS LES DROITS du compte qui pose la question : une liste que
// son rôle ne lit pas arrive vide, un incident hors de sa portée n'y figure
// pas — exactement ce que son poste voyait quand la lecture se faisait dans le
// navigateur. L'adaptateur (`infrastructure/`) est le seul à connaître les
// modules qui tiennent ces données.
// ============================================================================

import type { CopilotData } from "@/modules/assistant/copilot";

export const COPILOT_DATA = Symbol("COPILOT_DATA");

/** Le compte qui pose la question, tel que la session le porte. */
export interface CopilotViewer {
  username: string;
  role: string;
  /** Entités affectées (portée ABAC), résolues par le serveur à chaque requête. */
  scope?: Readonly<Record<string, string | undefined>>;
  /** Permissions effectives : `*` ou la liste nommée. */
  permissions: readonly string[] | "*";
}

export interface CopilotDataSource {
  /** Les données que ce compte a le droit de lire, au moment de la question. */
  read(viewer: CopilotViewer): Promise<CopilotData>;
}
