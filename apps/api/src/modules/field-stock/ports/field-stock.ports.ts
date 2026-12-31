// ============================================================================
// IRIS — ports du stock des hôpitaux de campagne : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { FieldStockState } from "@/modules/field-stock/domain/field-stock";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface FieldStockStore {
  load(): FieldStockState;
  save(state: FieldStockState): void;
}
export const FIELD_STOCK_STORE = Symbol("FIELD_STOCK_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface FieldStockDirectory {
  nameOf(username: string): string;
}
export const FIELD_STOCK_DIRECTORY = Symbol("FIELD_STOCK_DIRECTORY");

/** Les hôpitaux de campagne : ouverts ou repliés, et prévenus de ce qui leur manque. */
export interface FieldStockSites {
  /** Ouvert (`true`), replié (`false`), ou inconnu. */
  openOf(fieldId: string): boolean | undefined;
  /** Le stock de `fieldId` a changé ; `short` compte les articles qui manquent, hôpital par hôpital. */
  changed(fieldId: string | null, short: ReadonlyMap<string, number>): void;
}
export const FIELD_STOCK_SITES = Symbol("FIELD_STOCK_SITES");

/** L'heure du serveur. */
export interface FieldStockClock {
  now(): Date;
}
export const FIELD_STOCK_CLOCK = Symbol("FIELD_STOCK_CLOCK");
