// ============================================================================
// IRIS — ce qui peut répondre à une demande (ADR 0094)
//
// Un besoin ne s'adresse pas toujours à une unité : de l'eau part d'un dépôt,
// un blessé va à l'hôpital, une famille à un abri. Ce fichier dit, pour chaque
// nature de besoin, par quoi y répondre, et range ce qui est disponible du plus
// proche au plus lointain. Lectures pures : le serveur tranche.
// ============================================================================

import { whatAsked, type DispatchNeed, type QueueKind } from "@/lib/data/dispatch";
import { freeBeds, freeIcuBeds } from "@/lib/hospitals";
import { etaMinutes, haversineKm, type Suggestion } from "@/lib/reco";
import type { StockEntry } from "@/lib/registres";
import { fold } from "@/lib/roster";
import { sideOfHospital, sideOfUnit, type Side } from "@/lib/sides";
import { TRANSPORT_LIMITS, movementDraftOf, splitMinutes, type MovementDraft, type PlaceDraft, type TransportKind } from "@/lib/transport";
import type { FieldHospital, Hospital, Unit } from "@/lib/types";

type LngLat = [number, number];

/** Par quoi on répond : une unité, le matériel d'un dépôt, un hôpital, un abri. */
export type Way = "unit" | "depot" | "hospital" | "shelter";

const WAYS: Record<QueueKind, readonly Way[]> = {
  unit: ["unit"],
  logistics: ["depot", "unit"],
  medical: ["unit", "depot"],
  evac: ["hospital", "unit"],
  shelter: ["shelter", "depot", "unit"],
};

/** Ce qui répond à une demande, le plus direct d'abord : « des tentes et des vivres » pour un abri, c'est du matériel. */
export const waysFor = (kind: QueueKind, label = ""): readonly Way[] => (kind === "shelter" && asksGoods(label) ? ["depot", "shelter", "unit"] : WAYS[kind]);

/** Sans demande, on renforce une opération : d'une unité, ou de matériel. */
export const REINFORCE: readonly Way[] = ["unit", "depot"];

const trip = (from: LngLat, to: LngLat) => ({ km: haversineKm(from, to), etaMin: etaMinutes(from, to) });

// --- unités ---------------------------------------------------------------------

/** Les unités classées pour un besoin, selon ce qu'on peut en faire. */
export interface UnitsFor {
  /** Libres, et ce compte les affecte. */
  free: Suggestion[];
  /** Libres, mais affectées par un autre. */
  others: Suggestion[];
  /** Employées ailleurs. */
  busy: Suggestion[];
  /** Déjà sur cette opération : une tâche leur suffit. */
  serving: Suggestion[];
  /** La mieux placée des unités libres qui savent faire ; aucune sinon. */
  best: Suggestion | null;
}

/**
 * Une unité employée ailleurs n'est pas une réponse, même la plus proche : elle
 * passait pourtant en tête, et la « meilleure option » dépouillait une autre
 * opération. Les unités libres viennent seules, les autres se déplient.
 */
export function unitsFor(ranked: readonly Suggestion[], on: { serving: ReadonlySet<string>; employed: ReadonlySet<string>; assigns: (u: Unit) => boolean }): UnitsFor {
  const out: UnitsFor = { free: [], others: [], busy: [], serving: [], best: null };
  for (const s of ranked) {
    if (on.serving.has(s.unit.id)) out.serving.push(s);
    else if (on.employed.has(s.unit.id) || s.unit.dispo === "deployed") out.busy.push(s);
    else if (on.assigns(s.unit)) out.free.push(s);
    else out.others.push(s);
  }
  out.best = out.free.find((s) => !s.excluded && s.capMatched > 0) ?? null;
  return out;
}

// --- hôpitaux -------------------------------------------------------------------

export interface HospitalChoice {
  id: string;
  name: string;
  ll: LngLat;
  side: Side;
  field: boolean;
  /** Lits libres déclarés ; `null` si l'établissement n'a rien déclaré. */
  free: number | null;
  icu: number | null;
  km: number;
  etaMin: number;
}

/** Les hôpitaux qui ont des lits, du plus proche au plus lointain ; ceux qui n'ont rien déclaré après. Un hôpital plein n'est pas proposé. */
export function hospitalsNear(from: LngLat, hospitals: readonly Hospital[], fields: readonly FieldHospital[], except?: string): HospitalChoice[] {
  const fixed = hospitals.map((h) => ({ id: h.id, name: h.nom, ll: h.ll, side: sideOfHospital(h), field: false, free: freeBeds(h), icu: freeIcuBeds(h), ...trip(from, h.ll) }));
  const tents = fields.map((h) => ({ id: h.id, name: h.nom, ll: h.ll, side: sideOfHospital(h), field: true, free: Math.max(0, h.cap - h.occ - h.reserved), icu: null, ...trip(from, h.ll) }));
  // Un hôpital de campagne évacue vers un hôpital fixe : ses semblables viennent après.
  const fromTent = fields.some((h) => h.id === except);
  return [...fixed, ...tents]
    .filter((h) => h.free !== 0 && h.id !== except)
    .sort((a, b) => Number(a.free === null) - Number(b.free === null) || (fromTent ? Number(a.field) - Number(b.field) : 0) || a.km - b.km);
}

// --- dépôts ---------------------------------------------------------------------

export interface DepotChoice {
  unit: Unit;
  side: Side;
  /** Ce qu'on peut en sortir, les articles demandés d'abord. */
  lines: StockEntry[];
  /** Combien de ces articles répondent à ce qui est demandé. */
  matches: number;
  km: number;
  etaMin: number;
}

/** Les catégories d'articles qui servent à cette nature de besoin ; toutes, pour des vivres et du matériel. */
const STOCK_OF: Partial<Record<QueueKind, readonly string[]>> = { medical: ["medical", "hygiene"], shelter: ["campement", "hygiene", "vivres", "eau"] };

/** Sans la marque du pluriel : « tentes » et « tente » se retrouvent. */
const stem = (w: string) => (w.length > 3 ? w.replace(/[sx]$/, "") : w);

/** Ce qu'on écrit, sous la catégorie où le dépôt le range. */
const WORDS_OF_CAT = {
  vivres: ["repas", "nourriture", "alimentaire", "ravitaillement"],
  eau: ["boire", "potable"],
  energie: ["courant", "electricite", "electrogene", "eclairage"],
  campement: ["chauffage", "lit", "abri", "tente"],
};
const SYNONYMS = new Map(Object.entries(WORDS_OF_CAT).flatMap(([cat, words]) => words.map((w) => [stem(w), stem(cat)] as const)));
const SMALL_WORDS = new Set(["les", "des", "une", "pour", "sur", "avec", "dans", "vers", "aux", "par", "est", "son", "ses", "kva", "groupe", "kit", "pack", "materiel", "renfort", "personne", "jour", "the", "and", "for", "with"]);

const wordsOf = (text: string): string[] =>
  fold(text).split(/[^\p{L}\d]+/u).map(stem).filter((w) => w.length > 2 && !SMALL_WORDS.has(w) && !/^\d/.test(w));

/** La demande nomme-t-elle du matériel, et non des places ? */
function asksGoods(label: string): boolean {
  const goods = new Set([...SYNONYMS.keys(), ...SYNONYMS.values(), "couverture", "matela"]);
  return wordsOf(whatAsked(label)).some((w) => w !== "abri" && w !== "lit" && goods.has(w));
}

/** Cet article répond-il à ce que la demande dit, mot pour mot ou par sa catégorie ? */
export function answersLabel(line: Pick<StockEntry, "desig" | "cat">, label: string): boolean {
  const has = new Set([...wordsOf(line.desig), ...wordsOf(line.cat)]);
  return wordsOf(whatAsked(label)).some((w) => has.has(w) || has.has(SYNONYMS.get(w) ?? ""));
}

/** Une ligne qu'on peut charger : en état, et qu'il en reste. */
const loadable = (s: StockEntry) => s.cond === "ok" && s.stock > 0;

/** Les dépôts d'où le matériel peut partir : ceux qui ont ce qui est demandé d'abord, puis du plus proche au plus lointain. */
export function depotsNear(to: LngLat, stock: readonly StockEntry[], units: readonly Unit[], want: { kind: QueueKind | null; label: string }): DepotChoice[] {
  const cats = want.kind ? STOCK_OF[want.kind] : undefined;
  const byUnit = new Map<string, StockEntry[]>();
  for (const s of stock) if (loadable(s)) byUnit.set(s.unitId, [...(byUnit.get(s.unitId) ?? []), s]);
  return units
    .flatMap((unit): DepotChoice[] => {
      const all = byUnit.get(unit.id) ?? [];
      const named = all.filter((s) => answersLabel(s, want.label));
      const rest = all.filter((s) => !named.includes(s) && (!cats || cats.includes(fold(s.cat))));
      return named.length + rest.length === 0 ? [] : [{ unit, side: sideOfUnit(unit), lines: [...named, ...rest], matches: named.length, ...trip(unit.ll, to) }];
    })
    .sort((a, b) => Number(b.matches > 0) - Number(a.matches > 0) || a.km - b.km);
}

// --- le convoi qui y répond -------------------------------------------------------

const place = (label: string, ll: readonly number[]): PlaceDraft => ({ label: label.slice(0, TRANSPORT_LIMITS.place), lat: String(ll[1]), lon: String(ll[0]) });

const CONVOY_KIND: Record<QueueKind, TransportKind> = { evac: "medevac", logistics: "supply", shelter: "supply", medical: "logistics", unit: "logistics" };

/**
 * Le convoi tel qu'il se compose : du dépôt vers le lieu du besoin, ou du lieu
 * du besoin vers l'hôpital. Il reste à dire ce qu'il porte et avec quoi.
 */
export function convoyDraft(
  need: Pick<DispatchNeed, "kind" | "label" | "incidentId" | "target" | "entity"> | null,
  op: { id: string; titre: string; ll: LngLat },
  end: { depot?: Pick<Unit, "nom" | "ll">; hospital?: Pick<HospitalChoice, "name" | "ll"> },
): MovementDraft {
  const at = place(need?.entity?.name ?? op.titre, need?.target ?? op.ll);
  return {
    ...movementDraftOf(undefined, op.id),
    kind: need ? CONVOY_KIND[need.kind] : "supply",
    label: (need?.label ?? "").slice(0, TRANSPORT_LIMITS.label),
    origin: end.hospital ? at : end.depot ? place(end.depot.nom, end.depot.ll) : { label: "", lat: "", lon: "" },
    destination: end.hospital ? place(end.hospital.name, end.hospital.ll) : at,
  };
}

/** La durée du trajet, estimée tant que personne n'en sait plus. */
export function estimatedTrip(from: LngLat, to: LngLat): { hours: string; minutes: string; km: number } {
  const { h, m } = splitMinutes(Math.max(1, etaMinutes(from, to)));
  return { hours: String(h), minutes: String(m), km: haversineKm(from, to) };
}

/** Un nombre de personnes écrit dans la demande (« 40 personnes ») ; rien si elle n'en dit pas. */
export function peopleIn(label: string): number | null {
  const n = Number(/(\d[\d\s]*)/.exec(label)?.[1]?.replace(/\s/g, ""));
  return Number.isInteger(n) && n > 0 && n <= 5000 ? n : null;
}

// --- des places d'abri pour une demande ------------------------------------------------

type Expected = { from: string; shelterName: string; people: number; received: number; awaited: number };
/** D'où vient un groupe orienté pour une demande : son numéro d'abord, pour le retrouver. */
export const fromNeed = (need: Pick<DispatchNeed, "id" | "entity" | "label">): string => `${need.id} · ${need.entity?.name ?? need.label}`.slice(0, 120);

/** Ceux qu'on a déjà orientés pour cette demande : combien, et où. */
export function orientedFor(needId: string, arrivals: readonly Expected[]): { people: number; where: { name: string; people: number }[] } {
  const mine = arrivals.filter((a) => a.from.startsWith(`${needId} · `)).map((a) => ({ name: a.shelterName, people: a.received + a.awaited })).filter((a) => a.people > 0);
  return { people: mine.reduce((n, a) => n + a.people, 0), where: mine };
}
