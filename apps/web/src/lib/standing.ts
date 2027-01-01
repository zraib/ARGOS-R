// ============================================================================
// IRIS — ce qu'une opération tient encore (ADR 0061), ou ce qu'y tient un PC
// FAR qui se retire (ADR 0063), rangé pour être lu
//
// Le serveur rend une ligne par chose ; l'écran en fait une phrase par nature :
// « 3 unités relevées », et leurs noms. Les blessés et les personnes prêtées se
// comptent en personnes ; un abri se compte en abris, et dit qui il héberge.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { triageHref } from "@/lib/care-chain";
import { SHELTER_PARAM, UNIT_PARAM } from "@/lib/entites";
import { hospitalHref } from "@/lib/hospitals";
import { damageHref, HREF, incidentHref, morgueHref, needHref, orderHref, planHref, trackerHref, type NavKey } from "@/lib/nav";

export type StandingItem = components["schemas"]["StandingItem"];
export type StandingFate = StandingItem["fate"];
/** Ce qui se termine : l'opération, ou son PC FAR. */
export type StandingScope = "operation" | "far";
export const STANDING_FATES = ["blocks", "ends", "stays"] as const satisfies readonly StandingFate[];

type Kind = StandingItem["kind"];
/** La phrase d'une ligne : une demande et un convoi n'ont pas la même selon qu'ils finissent ou restent. */
export type StandingPhrase = Exclude<Kind, "request" | "convoy"> | "request_ends" | "request_stays" | "convoy_ends" | "convoy_stays";

export interface StandingLine {
  phrase: StandingPhrase;
  kind: Kind;
  fate: StandingFate;
  /** Le nombre que dit la phrase. */
  n: number;
  /** Les personnes que tiennent ces sites, s'ils en tiennent. */
  people?: number;
  items: StandingItem[];
  beforeFarEnds: boolean;
}

/** Leur `count` est la chose même : des blessés, des personnes, des véhicules, des articles. */
const COUNTED: ReadonlySet<Kind> = new Set(["wounded", "body", "evacuating", "homeless", "arriving", "people", "vehicles", "equipment"]);
/** Des sites ouverts, qui tiennent du monde. */
const SITES: ReadonlySet<Kind> = new Set(["shelter", "field_hospital", "morgue"]);

const phraseOf = ({ kind, fate }: StandingItem): StandingPhrase => (kind === "request" || kind === "convoy" ? (`${kind}_${fate === "ends" ? "ends" : "stays"}` as const) : kind);
const total = (items: readonly StandingItem[]) => items.reduce((t, e) => t + (e.count ?? 0), 0);

/** Les lignes d'un sort, dans l'ordre du serveur. */
export function standingLines(items: readonly StandingItem[], fate: StandingFate): StandingLine[] {
  const groups = new Map<StandingPhrase, StandingItem[]>();
  for (const e of items) if (e.fate === fate) groups.set(phraseOf(e), [...(groups.get(phraseOf(e)) ?? []), e]);
  return [...groups].map(([phrase, list]) => {
    const { kind } = list[0];
    return {
      phrase,
      kind,
      fate,
      n: COUNTED.has(kind) ? total(list) : list.length,
      ...(SITES.has(kind) && total(list) > 0 ? { people: total(list) } : {}),
      items: list.filter((e) => e.label !== ""),
      beforeFarEnds: list.some((e) => e.beforeFarEnds),
    };
  });
}

/** Un blessé, un corps ou des sans-abri attendent encore, ou un tracé militaire est en place : la clôture, ou la fin du PC FAR, serait refusée. */
export const blocked = (items: readonly StandingItem[]): boolean => items.some((e) => e.fate === "blocks");

/** L'écran où la chose se règle ; aucun pour un tracé, que la fiche de l'incident montre déjà. */
export function standingHref(e: StandingItem, incidentId: string): { href: string; nav: NavKey } | null {
  const id = encodeURIComponent(e.id);
  switch (e.kind) {
    case "wounded":
    case "body":
    case "evacuating":
    case "triage_point":
      return { href: triageHref(incidentId), nav: "triage" };
    case "homeless":
      return { href: damageHref(e.id), nav: "damage" };
    case "unit":
      return { href: `${HREF.opsnet}?${UNIT_PARAM}=${id}`, nav: "opsnet" };
    case "people":
      return { href: HREF.personnel, nav: "personnel" };
    case "vehicles":
    case "equipment":
      return { href: HREF.equip, nav: "equip" };
    case "request":
      return { href: needHref(e.id), nav: "dispatch" };
    case "work_order":
    case "work_to_check":
      return { href: orderHref(e.id), nav: "workorders" };
    case "tracker":
      return { href: trackerHref(e.id), nav: "trackers" };
    case "plan":
      return { href: planHref(e.id), nav: "plans" };
    case "convoy":
      return { href: HREF.dispatch, nav: "dispatch" };
    case "arriving":
      return { href: `${HREF.shelters}?${SHELTER_PARAM}=${id}&volet=fam`, nav: "shelters" };
    case "shelter":
      return { href: `${HREF.shelters}?${SHELTER_PARAM}=${id}`, nav: "shelters" };
    case "field_hospital":
      return { href: hospitalHref(e.id), nav: "hospitals" };
    case "morgue":
      return { href: morgueHref(e.id), nav: "morgue" };
    case "tracing":
    case "planned_tracing":
      return { href: `${incidentHref(incidentId)}?vue=terrain`, nav: "map" };
    default:
      return null;
  }
}
