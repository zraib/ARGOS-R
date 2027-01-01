// ============================================================================
// IRIS — les familles d'un abri et la recherche d'un proche (ADR 0051)
//
// Le serveur tient les registres et cherche ; ici, ce que l'écran en déduit :
// les places après une arrivée, la conduite à tenir devant la famille. Fonctions
// pures.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type S = components["schemas"];
export type HouseholdsView = S["HouseholdsView"];
export type Household = S["HouseholdView"];
export type AnnouncedHousehold = S["AnnouncedView"];
/** Des personnes que le terrain envoie ici : on les inscrit famille par famille (ADR 0092). */
export type ExpectedArrival = S["ExpectedView"];
export type FamilyNeed = Household["needs"][number];
export type Departure = NonNullable<Household["left"]>["to"];
export type RelativesBoard = S["RelativesBoardView"];
export type RelativeRequest = S["RelativeRequestView"];
export type RequestStage = RelativeRequest["stage"];
export type Trace = S["Trace"];
export type TraceHit = S["TraceHit"];

export const FAMILY_NEEDS = ["infant", "pregnancy", "reduced_mobility", "treatment", "elderly", "minor_alone", "psychological"] as const satisfies readonly FamilyNeed[];
export const DEPARTURES = ["home", "relatives", "shelter", "hospital", "other"] as const satisfies readonly Departure[];
export const REQUEST_STAGES = ["searching", "located", "closed"] as const satisfies readonly RequestStage[];
export const CLOSINGS = ["found_by_family", "withdrawn", "mistake"] as const;
export const FAMILY_LIMITS = { headChars: 80, people: 40, noteChars: 300, nameChars: 60, phoneChars: 24 } as const;

/** Un proche ne retrouverait pas une famille partie à l'hôpital ou ailleurs sans le lieu. */
export const placeRequired = (to: Departure): boolean => to === "hospital" || to === "other";

/** Comme le serveur compare : la casse et les accents ne changent pas un nom. */
export const plain = (v: string): string => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export type FamilyFilter = "here" | "needs" | "gone";

export function familiesShown(families: readonly Household[], filter: FamilyFilter, q: string): Household[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return families.filter((h) => {
    if (filter === "gone" ? !h.left : !!h.left) return false;
    if (filter === "needs" && h.needs.length === 0) return false;
    const text = plain(`${h.head ?? ""} ${h.id} ${h.note ?? ""}`);
    return words.every((w) => text.includes(w));
  });
}

export function familyCounts(view: HouseholdsView): Record<FamilyFilter, number> {
  const here = view.families.filter((h) => !h.left);
  return { here: here.length, needs: here.filter((h) => h.needs.length > 0).length, gone: view.families.length - here.length };
}

/** Les hébergés après l'inscription : une famille déjà comptée ne change le nombre que s'il était trop bas. */
export function occupantsAfter(view: Pick<HouseholdsView, "occupants" | "registered">, people: number, opts: { before?: number; counted?: boolean } = {}): number {
  if (opts.counted) return Math.max(view.occupants, view.registered + people);
  return view.occupants + people - (opts.before ?? 0);
}

/** La règle du serveur : le nombre d'hébergés ne monte pas au-dessus de la capacité. */
export const fits = (view: Pick<HouseholdsView, "occupants" | "capacity">, after: number): boolean => after <= view.occupants || after <= view.capacity;

/** Ce que l'opérateur peut dire à la famille. */
export type Advice = "sheltered" | "left" | "injured" | "missing" | "unsigned" | "signed";
export const adviceOf = (t: Pick<Trace, "state" | "signed">): Advice => (t.state === "dead" ? (t.signed ? "signed" : "unsigned") : t.state);

export const soughtName = (s: { firstName?: string; lastName: string }): string => [s.firstName, s.lastName].filter(Boolean).join(" ");

/** Les demandes qu'une piste attend : une trace propose, personne n'a tranché. */
export const withLeads = (requests: readonly RelativeRequest[]): number => requests.filter((r) => r.stage === "searching" && r.hits.length > 0).length;

/** Assez de chiffres pour rappeler, comme le serveur l'exige. */
export const callable = (phone: string): boolean => phone.replace(/\D/g, "").length >= 6;
