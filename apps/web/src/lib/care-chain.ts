// ============================================================================
// IRIS — la chaîne de prise en charge d'une opération, éclatée (ADR 0049)
//
// Le serveur compose la chaîne ; ici, ce que le dessin en déduit : les liens
// d'une pièce, l'épaisseur d'un trait, l'écran où une pièce s'ouvre.
// Fonctions pures.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { SHELTER_PARAM, UNIT_PARAM } from "@/lib/entites";
import { hospitalHref } from "@/lib/hospitals";
import { HREF, type NavKey } from "@/lib/nav";

type S = components["schemas"];
export type CareChain = S["CareChainView"];
export type CareUnit = S["CareUnit"];
export type CarePoint = S["CarePoint"];
export type CareSite = S["CareSite"];
export type CareMorgue = S["CareMorgue"];
export type CareShelter = S["CareShelter"];
export type CareFlow = S["CareFlow"];
export type CareGap = S["CareGap"];

export type Piece =
  | { stage: "rescue"; key: string; unit: CareUnit }
  | { stage: "triage"; key: string; point: CarePoint }
  | { stage: "care"; key: string; site: CareSite }
  | { stage: "after"; key: string; morgue: CareMorgue }
  | { stage: "after"; key: string; shelter: CareShelter };

export type CareStage = Piece["stage"];
export const CARE_STAGES: readonly CareStage[] = ["rescue", "triage", "care", "after"];

/** Toutes les pièces, étape par étape, dans l'ordre du serveur. */
export function piecesOf(chain: CareChain): Record<CareStage, Piece[]> {
  return {
    rescue: chain.units.map((unit) => ({ stage: "rescue", key: unit.key, unit })),
    triage: chain.points.map((point) => ({ stage: "triage", key: point.key, point })),
    care: chain.sites.map((site) => ({ stage: "care", key: site.key, site })),
    after: [...chain.morgues.map((morgue): Piece => ({ stage: "after", key: morgue.key, morgue })), ...chain.shelters.map((shelter): Piece => ({ stage: "after", key: shelter.key, shelter }))],
  };
}

export function pieceName(p: Piece): string {
  if ("unit" in p) return p.unit.nom;
  if ("point" in p) return p.point.nom;
  if ("site" in p) return p.site.nom;
  return "morgue" in p ? p.morgue.nom : p.shelter.nom;
}

/** Au-delà, une colonne se replie : les premières pièces, puis « voir la suite ». */
export const COLUMN_CAP = 7;

/** Les pièces montrées d'une colonne : les premières, plus celles qu'on désigne. */
export function shown(pieces: readonly Piece[], all: boolean, focus: ReadonlySet<string>, cap = COLUMN_CAP): Piece[] {
  // Une seule de trop tient autant de place que le bouton qui la cache.
  if (all || pieces.length <= cap + 1) return [...pieces];
  return pieces.filter((p, i) => i < cap || focus.has(p.key));
}

export const flowTotal = (f: CareFlow): number => f.asked + f.reserved + f.coming + f.arrived;

/** Ce qu'un trait dit d'abord : des victimes en route, un lit attendu, ou des arrivées. */
export function flowState(f: CareFlow): "coming" | "awaited" | "arrived" {
  return f.coming > 0 ? "coming" : f.asked + f.reserved > 0 ? "awaited" : "arrived";
}

/** Épaisseur d'un trait : elle croît avec le nombre, sans qu'un gros flux écrase les autres. */
export function flowWidth(n: number): number {
  return n <= 0 ? 0 : Math.min(7, 1.25 + 0.95 * Math.sqrt(n));
}

/** Les pièces reliées à celles qu'on désigne, elles comprises. */
export function linked(flows: readonly CareFlow[], focus: ReadonlySet<string>): Set<string> {
  const out = new Set(focus);
  for (const f of flows) {
    if (focus.has(f.from)) out.add(f.to);
    if (focus.has(f.to)) out.add(f.from);
  }
  return out;
}

/** D'où viennent, et où vont, les victimes d'une pièce. Le plus gros flux d'abord. */
export function flowsOf(flows: readonly CareFlow[], key: string): { from: CareFlow[]; to: CareFlow[] } {
  const big = (a: CareFlow, b: CareFlow) => flowTotal(b) - flowTotal(a);
  return { from: flows.filter((f) => f.to === key).sort(big), to: flows.filter((f) => f.from === key).sort(big) };
}

/** Le tri d'une opération. */
export const triageHref = (incidentId: string): string => `${HREF.triage}?incident=${encodeURIComponent(incidentId)}`;

/** L'écran où la pièce s'ouvre ; aucun pour un établissement dont ce compte n'a que le nom. */
export function pieceHref(p: Piece, incidentId: string): { href: string; nav: NavKey } | null {
  if ("unit" in p) return { href: `${HREF.opsnet}?${UNIT_PARAM}=${encodeURIComponent(p.unit.id)}`, nav: "opsnet" };
  if ("point" in p) return { href: triageHref(incidentId), nav: "triage" };
  if ("site" in p) return p.site.id ? { href: hospitalHref(p.site.id), nav: "hospitals" } : null;
  if ("morgue" in p) return { href: `${HREF.morgue}?site=${encodeURIComponent(p.morgue.id)}`, nav: "morgue" };
  return { href: `${HREF.shelters}?${SHELTER_PARAM}=${encodeURIComponent(p.shelter.id)}`, nav: "shelters" };
}
