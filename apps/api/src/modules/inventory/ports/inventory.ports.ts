// ============================================================================
// IRIS — ports du journal des mouvements de stock : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { InventoryState, MovementItem } from "@/modules/inventory/domain/movements";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface InventoryStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): InventoryState;
  save(state: InventoryState): void;
}
export const INVENTORY_STORE = Symbol("INVENTORY_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface InventoryDirectory {
  nameOf(username: string): string;
}
export const INVENTORY_DIRECTORY = Symbol("INVENTORY_DIRECTORY");

/** Un parc : l'unité qui le tient et son nom. */
export interface ParkRef {
  unitId: string;
  name: string;
}

/** Un article tel que le parc le tient, avec ce qu'un transfert recopie. */
export interface ParkItem extends MovementItem {
  cond: "ok" | "repair" | "oos";
}

/**
 * Les parcs d'équipement, tenus par le domaine. Le journal fait varier leurs
 * stocks ; il ne crée ni ne retire d'article, sauf l'article qu'un transfert
 * fait naître dans le parc qui reçoit.
 */
export interface InventoryParks {
  item(itemId: string): ParkItem | undefined;
  /** Le nom de l'unité qui tient le parc, ou `undefined` si elle n'existe pas. */
  unitName(unitId: string): string | undefined;
  /** Les parcs de la station : chaque unité, avec son nom (destinations d'un transfert). */
  list(): ParkRef[];
  /** Fait varier le stock ; rend le stock après le mouvement. */
  shift(itemId: string, delta: number): number;
  /** Le parc `unitId` reçoit `qty` exemplaires : rend l'article qui les a reçus et son stock. */
  receive(unitId: string, model: Pick<ParkItem, "desig" | "cat" | "cond">, qty: number): { itemId: string; stock: number };
}
export const INVENTORY_PARKS = Symbol("INVENTORY_PARKS");

/** Les incidents de la station : une sortie peut partir pour l'un d'eux. */
export interface InventoryIncidents {
  /** Le libellé de l'incident (« INC-2616 · Séisme… »), ou `undefined` s'il n'existe pas. */
  labelOf(incidentId: string): string | undefined;
}
export const INVENTORY_INCIDENTS = Symbol("INVENTORY_INCIDENTS");

/** Prévient les postes ouverts que le journal a changé. */
export interface InventoryEvents {
  changed(): void;
}
export const INVENTORY_EVENTS = Symbol("INVENTORY_EVENTS");

/** L'heure du serveur. */
export interface InventoryClock {
  now(): Date;
}
export const INVENTORY_CLOCK = Symbol("INVENTORY_CLOCK");
