// ============================================================================
// IRIS — ports des hôpitaux de campagne : ce dont le cas d'usage a besoin du dehors
// ============================================================================
import type { FieldKind, FieldState } from "@/modules/field-hospitals/domain/field-hospital";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface FieldStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): FieldState;
  save(state: FieldState): void;
}
export const FIELD_STORE = Symbol("FIELD_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface FieldDirectory {
  nameOf(username: string): string;
}
export const FIELD_DIRECTORY = Symbol("FIELD_DIRECTORY");

/** Un établissement du réseau : son nom, sa position, le réseau de ses hôpitaux de campagne. */
export interface FieldParent {
  id: string;
  name: string;
  /** Réseau proposé par défaut pour un hôpital de campagne qui lui est rattaché. */
  fieldKind: FieldKind;
  /** Position [longitude, latitude], proposée par défaut. */
  ll: [number, number];
}

/** Les établissements, tenus par le domaine. */
export interface FieldParents {
  find(hid: string): FieldParent | undefined;
}
export const FIELD_PARENTS = Symbol("FIELD_PARENTS");

/** Prévient les postes ouverts que les hôpitaux de campagne ont changé. */
export interface FieldEvents {
  changed(hospitalIds: string[]): void;
  /** L'hôpital de campagne sert une autre opération qu'avant, ou plus aucune (ADR 0062). */
  served(field: { id: string; name: string }, before: string | undefined, after: string | undefined, by: string): void;
}
export const FIELD_EVENTS = Symbol("FIELD_EVENTS");

/** L'heure du serveur. */
export interface FieldClock {
  now(): Date;
}
export const FIELD_CLOCK = Symbol("FIELD_CLOCK");
