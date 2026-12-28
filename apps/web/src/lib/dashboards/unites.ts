// ============================================================================
// IRIS — tableau de bord d'OPSnet : lectures pures
//
// Une unité se lit par ce qu'elle peut engager. Les forces se comptent en
// EFFECTIF, pas en nombre d'unités : dix sections de dix hommes ne valent pas
// une brigade de cent.
// ============================================================================

import { CORPS_ORDER, corpsOf, type CorpsKey } from "@/lib/corps";
import type { Capability } from "@/lib/reco";
import type { Unit } from "@/lib/types";

export const CAPABILITIES: readonly Capability[] = ["sar", "medical", "genie", "hydraulique", "eau", "logistique", "transmissions", "nrbc", "aeroporte"];

export type Dispo = Unit["dispo"];

export interface CapabilityCell {
  /** Unités qui ont l'aptitude, et celles qui sont prêtes à partir. */
  units: number;
  ready: number;
}

export interface CapabilityRow extends CapabilityCell {
  capability: Capability;
  byCorps: Partial<Record<CorpsKey, CapabilityCell>>;
  /** Effectif des unités prêtes qui ont l'aptitude. */
  strength: number;
}

/**
 * Qui sait faire quoi, par corps : une ligne par aptitude tenue par au moins
 * une unité, celles qu'aucune unité prête ne couvre d'abord.
 */
export function capabilityCoverage(units: readonly Unit[]): { rows: CapabilityRow[]; corps: CorpsKey[] } {
  const corps = CORPS_ORDER.filter((c) => units.some((u) => corpsOf(u) === c));
  const cellOf = (list: readonly Unit[]): CapabilityCell => ({ units: list.length, ready: list.filter((u) => u.dispo === "ready").length });
  const rows = CAPABILITIES.map((capability) => {
    const able = units.filter((u) => u.capabilities?.includes(capability));
    return {
      capability,
      ...cellOf(able),
      strength: able.filter((u) => u.dispo === "ready").reduce((n, u) => n + u.eff, 0),
      byCorps: Object.fromEntries(corps.map((c) => [c, cellOf(able.filter((u) => corpsOf(u) === c))])) as CapabilityRow["byCorps"],
    };
  })
    .filter((r) => r.units > 0)
    .sort((a, b) => a.ready - b.ready || a.units - b.units || CAPABILITIES.indexOf(a.capability) - CAPABILITIES.indexOf(b.capability));
  return { rows, corps };
}

/** Les aptitudes que la station possède mais qu'aucune unité prête ne tient en ce moment. */
export const uncovered = (rows: readonly CapabilityRow[]): Capability[] => rows.filter((r) => r.ready === 0).map((r) => r.capability);

/** L'effectif de chaque corps selon sa disponibilité. */
export function strengthByCorps(units: readonly Unit[]): { corps: CorpsKey; units: number; strength: Record<Dispo, number> }[] {
  return CORPS_ORDER.map((corps) => {
    const list = units.filter((u) => corpsOf(u) === corps);
    const eff = (d: Dispo) => list.filter((u) => u.dispo === d).reduce((n, u) => n + u.eff, 0);
    return { corps, units: list.length, strength: { ready: eff("ready"), standby: eff("standby"), deployed: eff("deployed") } };
  }).filter((r) => r.units > 0);
}

/** Au-dessous, une unité n'est pas en état de partir (seuil de la jauge de préparation). */
export const READINESS_LOW = 60;
export const READINESS_OK = 80;

/** Les unités les moins préparées parmi celles qu'on pourrait encore engager : là où une remise en condition paie. */
export function weakest(units: readonly Unit[], max = 6): Unit[] {
  return units
    .filter((u) => u.dispo !== "deployed")
    .sort((a, b) => a.readiness - b.readiness || b.eff - a.eff || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, max);
}
