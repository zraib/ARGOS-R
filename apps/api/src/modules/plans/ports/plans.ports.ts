// ============================================================================
// IRIS — ports du registre des plans : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { PlanAction, PlansState } from "@/modules/plans/domain/plans";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface PlansStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): PlansState;
  save(state: PlansState): void;
}
export const PLANS_STORE = Symbol("PLANS_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface PlansDirectory {
  nameOf(username: string): string;
}
export const PLANS_DIRECTORY = Symbol("PLANS_DIRECTORY");

/** Un plan déclenché ou levé, tel qu'on l'annonce à ceux qu'il fait agir. */
export interface PlanCall {
  step: "triggered" | "stood_down";
  planId: string;
  name: string;
  /** Les régions couvertes ; vide : tout le pays. */
  regions: readonly string[];
  incidentId?: string;
  /** Ce qui revient à chaque fonction : tout au déclenchement, ce qui reste à la levée. */
  tasks: readonly { owner: PlanAction["owner"]; count: number }[];
  by: string;
  byName: string;
}

/** Prévient les postes ouverts que le registre a changé, et ceux qu'un plan fait agir. */
export interface PlansEvents {
  changed(): void;
  called(call: PlanCall): void;
}
export const PLANS_EVENTS = Symbol("PLANS_EVENTS");

/** Une opération pour laquelle un plan se déclenche. */
export interface PlanOperation {
  id: string;
  title: string;
  region: string;
}

/** Les opérations ouvertes, et celles que voit un compte. */
export interface PlansIncidents<U = unknown> {
  /** L'opération si elle est ouverte ; `undefined` sinon. */
  open(id: string): PlanOperation | undefined;
  titleOf(id: string): string | undefined;
  /** Ce que ce compte voit. */
  reach(user: U): (incidentId: string) => boolean;
  /** Une ligne au fil de l'opération. */
  note(id: string, line: string): void;
}
export const PLANS_INCIDENTS = Symbol("PLANS_INCIDENTS");

/** Ce que la main courante retient d'un plan. */
export type PlanJournalKind = "plan_activation" | "plan_stand_down" | "plan_action" | "plan_action_undone";

/**
 * La main courante de crise (tableau ORSEC) : le déclenchement d'un plan, ses
 * actions et sa levée y sont inscrits sous le nom de qui les a faits.
 */
export interface PlansJournal {
  note(kind: PlanJournalKind, label: string, username: string): void;
}
export const PLANS_JOURNAL = Symbol("PLANS_JOURNAL");

/** L'heure du serveur. */
export interface PlansClock {
  now(): Date;
}
export const PLANS_CLOCK = Symbol("PLANS_CLOCK");
