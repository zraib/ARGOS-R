/** Matrice des feature flags : module → activé globalement. */
export type FeatureFlags = Record<string, boolean>;

export interface FlagsRepository {
  all(): Promise<FeatureFlags>;
  set(key: string, enabled: boolean): Promise<FeatureFlags>;
}

export const FLAGS_REPOSITORY = "FLAGS_REPOSITORY";

/**
 * Flags par défaut (un par module pilotable, §6.15). Cette liste est aussi
 * celle des clés ADMISES : une clé absente d'ici est refusée à l'écriture.
 * `seismic` (sismologie et météo) et `simulation` (l'épreuve des moyens posée
 * hors de toute fiche, ADR 0107 ; la clé date de l'écran « Et si » qu'elle
 * remplace) ont chacun leur interrupteur dans Paramètres › Modules.
 */
export const DEFAULT_FLAGS: Record<string, boolean> = {
  incidents: true, map: true, dispatch: true, triage: true,
  equip: true, units: true, personnel: true, workorders: true,
  hospitals: true, ics: true, damage: true, shelters: true,
  orsec: true, plans: true, comms: true, reports: true, analytics: true,
  assistant: true, seismic: true, simulation: true,
};

/** La clé désigne-t-elle un module pilotable ? */
export function isFlagKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(DEFAULT_FLAGS, key);
}

/**
 * Matrice servie : les valeurs enregistrées, complétées des modules que le
 * stockage ne connaît pas encore, à leur valeur par défaut. Un module ajouté à
 * `DEFAULT_FLAGS` apparaît ainsi sur une installation dont le stockage date
 * d'avant lui, sans migration.
 */
export function withDefaults(stored: FeatureFlags): FeatureFlags {
  return { ...DEFAULT_FLAGS, ...stored };
}
