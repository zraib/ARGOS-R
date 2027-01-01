// ============================================================================
// IRIS — ports du triage de masse : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { BedSite } from "@/modules/triage/domain/beds";
import type { BedRequest, BedSiteKind, EntrustedBody, SiteRef, TriageCount, TriageState, TriageVictim } from "@/modules/triage/domain/triage";

/** Où l'état est gardé (instantané en base ou en fichier). */
export interface TriageStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): TriageState;
  save(state: TriageState): void;
}
export const TRIAGE_STORE = Symbol("TRIAGE_STORE");

/** Nom affiché d'un compte (grade et nom), lu dans le registre des comptes. */
export interface TriageDirectory {
  nameOf(username: string): string;
}
export const TRIAGE_DIRECTORY = Symbol("TRIAGE_DIRECTORY");

/** Les incidents qu'un point de tri peut servir. */
export interface TriageIncidents {
  /** Les incidents ouverts, du plus récent au plus ancien. */
  open(): { id: string; titre: string }[];
  titleOf(id: string): string | undefined;
  positionOf(id: string): [number, number] | undefined;
  /** Ce que le tri a compté, par opération : le bilan de chacune ne peut pas dire moins. */
  count(counts: ReadonlyMap<string, TriageCount>): void;
}
export const TRIAGE_INCIDENTS = Symbol("TRIAGE_INCIDENTS");

/** Un hôpital de campagne tel que le tri le lit. */
export interface FieldSite {
  id: string;
  nom: string;
  ll: [number, number];
  /** L'établissement de rattachement ; vide pour un autonome. */
  parentId: string;
  /** L'opération qu'il sert (ADR 0049). */
  incidentId?: string;
  open: boolean;
  /** Il a un responsable dans IRIS : lui seul y tient le tri. */
  answers: boolean;
}

/** Les établissements qui reçoivent des blessés, et leurs lits. */
export interface TriageBeds {
  /** Ceux qui sont ouverts et ont déclaré leur occupation. */
  sites(): BedSite[];
  site(kind: BedSiteKind, id: string): BedSite | undefined;
  field(id: string): FieldSite | undefined;
  /** Les lits réservés, par établissement (`kind:id`) : le tri fait autorité. */
  setReserved(counts: ReadonlyMap<string, number>): void;
  /** Des victimes arrivent dans un établissement, ou en partent. */
  shift(kind: BedSiteKind, id: string, delta: number): void;
}
export const TRIAGE_BEDS = Symbol("TRIAGE_BEDS");

/** Un pas d'une demande de lit, à dire à celui qui doit agir ou savoir. */
export interface BedStep {
  step: "asked" | "accepted" | "refused" | "withdrawn" | "departed";
  victim: TriageVictim;
  bed: BedRequest;
  actor: { username: string; name: string };
  /** Le motif d'un refus. */
  reason?: string;
  /** L'établissement qu'IRIS propose après un refus. */
  next?: string;
}

/** Prévient les postes ouverts et les comptes concernés. */
export interface TriageEvents {
  changed(): void;
  bed(step: BedStep): void;
}
export const TRIAGE_EVENTS = Symbol("TRIAGE_EVENTS");

/** Ce qu'on dit d'un mort en confiant son corps ; l'opération et le côté viennent de sa fiche. */
export interface BodyInput {
  /** La morgue qui le reçoit. */
  mid: string;
  /** La personne du bilan de l'opération, quand elle y est déjà nommée. */
  victimId?: string;
  lastName?: string;
  firstName?: string;
  cni?: string;
  sex?: "m" | "f" | "unknown";
  age?: number;
  ageRange?: string;
  note?: string;
  deathAt?: string;
}

/** Le service morgue : le dossier s'ouvre, le bilan compte le décès, la morgue est prévenue. */
export interface TriageBodies {
  entrust(
    body: BodyInput & { tag: string; incidentId?: string; military?: boolean },
    from: { site?: SiteRef; label: string },
    teller: { username: string; civil: boolean; sees(kind: "morgue", id: string): boolean },
  ): EntrustedBody;
}
export const TRIAGE_BODIES = Symbol("TRIAGE_BODIES");

/** L'heure du serveur. */
export interface TriageClock {
  now(): Date;
}
export const TRIAGE_CLOCK = Symbol("TRIAGE_CLOCK");
