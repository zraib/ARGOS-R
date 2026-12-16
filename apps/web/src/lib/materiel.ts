// ============================================================================
// IRIS — Moyens et équipement : lectures pures de la recherche des moyens
// (ADR 0032)
//
// La recherche des moyens (`/directory/means`) sert d'un bloc les véhicules de
// toutes les entités et les lignes de stock de tous les parcs. L'écran y
// cherche d'une seule saisie, filtre par nature, par catégorie de véhicule,
// par type d'entité et par disponibilité, compte, et range les engagements.
// Une même facette « disponibilité » vaut pour les deux : un véhicule en
// maintenance et un article « à réparer » disent la même chose à qui prépare
// un départ. Les règles qui comptent (ressource libre, stock suffisant, tout
// le lot ou rien) restent celles du serveur.
// ============================================================================

import { fold, type VehicleKind, type VehicleStatus } from "@/lib/roster";
import {
  NO_MEANS_FILTER,
  byIncident,
  filterStock,
  filterVehicleCards,
  isFree,
  suggestMeans,
  vehicleText,
  type EngagementView,
  type MeansFilter,
  type StockEntry,
  type Suggestion,
  type VehicleCard,
} from "@/lib/registres";

/** Ce que la recherche montre : tout, les véhicules, ou le matériel des parcs. */
export type MeansScope = "all" | "vehicles" | "stock";

export interface MaterielFilter extends MeansFilter {
  scope: MeansScope;
}

export const NO_MATERIEL_FILTER: MaterielFilter = { ...NO_MEANS_FILTER, scope: "all" };

/** Le filtre d'un écran ne retient rien : tout est montré. */
export const filterIsEmpty = (f: MaterielFilter) =>
  !f.q.trim() && f.scope === "all" && f.kind === "all" && f.holderKind === "all" && f.status === "all";

/** Les états d'un véhicule, du plus disponible au moins disponible (ordre des barres). */
export const VEHICLE_STATUS_ORDER: readonly VehicleStatus[] = ["available", "engaged", "maintenance", "out_of_service"];

// --- matériel des parcs ------------------------------------------------------------

/** Sous son seuil d'alerte : la ligne à réapprovisionner. */
export const isLow = (s: StockEntry) => s.stock < s.threshold;

/**
 * Quantité qu'on peut réellement envoyer sur un incident : une ligne à réparer
 * ou hors service reste au parc, même s'il en reste en stock.
 */
export const stockEngageable = (s: StockEntry) => (s.cond === "ok" ? Math.max(0, s.stock) : 0);

/**
 * Le matériel suit les mêmes facettes que les véhicules, là où elles ont un
 * sens : il n'a pas de catégorie de véhicule (filtre → aucun article), il est
 * tenu par le parc d'une unité (un autre type d'entité → aucun article), et
 * sa disponibilité se lit dans son stock et son état (« à réparer » ↔ en
 * maintenance, « hors service » ↔ hors service, « engagé » : une part est
 * sortie sur un incident).
 */
export function filterStockLines(stock: readonly StockEntry[], f: MaterielFilter): StockEntry[] {
  if (f.scope === "vehicles" || f.kind !== "all") return [];
  if (f.holderKind !== "all" && f.holderKind !== "unit") return [];
  return filterStock(stock, f.q).filter((s) => {
    switch (f.status) {
      case "all":
        return true;
      case "free":
      case "available":
        return s.stock > 0 && s.cond === "ok";
      case "engaged":
        return s.engaged > 0;
      case "maintenance":
        return s.cond === "repair";
      case "out_of_service":
        return s.cond === "oos";
      default:
        return true;
    }
  });
}

/**
 * Les véhicules du filtre ; aucun quand la recherche ne vise que le matériel.
 * La saisie se cherche aussi dans le nom de la catégorie, dans la langue de
 * l'écran (`kindLabel`) : « camion » trouve un camion dont le modèle ne le dit pas.
 */
export function filterVehicles(vehicles: readonly VehicleCard[], f: MaterielFilter, kindLabel?: (k: VehicleKind) => string): VehicleCard[] {
  if (f.scope === "stock") return [];
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  return filterVehicleCards(vehicles, { ...f, q: "" }).filter((v) => {
    if (words.length === 0) return true;
    const text = `${vehicleText(v)} ${kindLabel ? fold(kindLabel(v.kind)) : ""}`;
    return words.every((w) => text.includes(w));
  });
}

// --- saisie semi-automatique ------------------------------------------------------

/** Une suggestion de la recherche des moyens : celles du registre, plus les catégories de véhicule. */
export type MeansSuggestion = Suggestion | { kind: "vkind"; value: string; count: number; vkind: VehicleKind };

/**
 * Les suggestions pour un début de saisie : d'abord les catégories de véhicule
 * dont le nom (dans la langue de l'écran) commence ainsi — choisie, une
 * catégorie devient un filtre, pas un texte —, puis immatriculations,
 * modèles, articles, catégories d'article et entités. Rien sous deux lettres.
 */
export function suggestMaterial(
  vehicles: readonly VehicleCard[],
  stock: readonly StockEntry[],
  q: string,
  kinds: readonly VehicleKind[],
  kindLabel: (k: VehicleKind) => string,
  max = 8,
): MeansSuggestion[] {
  const motif = fold(q.trim());
  if (motif.length < 2) return [];
  const byKind: MeansSuggestion[] = kinds
    .filter((k) => fold(kindLabel(k)).split(/[\s'’-]+/).some((w) => w.startsWith(motif)) || fold(kindLabel(k)).startsWith(motif))
    .map((k) => ({ kind: "vkind" as const, value: kindLabel(k), vkind: k, count: vehicles.filter((v) => v.kind === k).length }))
    .filter((s) => s.count > 0);
  return [...byKind, ...suggestMeans(vehicles, stock, q)].slice(0, max);
}

/**
 * Ce que fait une suggestion choisie : une catégorie de véhicule devient le
 * filtre de catégorie (la saisie se vide) ; sinon son texte devient la
 * recherche, et une immatriculation ou un modèle ne cherche plus que parmi
 * les véhicules, un article ou sa catégorie parmi le matériel. Une entité
 * garde les deux.
 */
export function applySuggestion(f: MaterielFilter, s: MeansSuggestion): MaterielFilter {
  if (s.kind === "vkind") return { ...f, q: "", kind: s.vkind, scope: "vehicles" };
  const scope: MeansScope = s.kind === "plate" || s.kind === "model" ? "vehicles" : s.kind === "item" || s.kind === "cat" ? "stock" : f.scope;
  return { ...f, q: s.value, scope };
}

// --- chiffres ---------------------------------------------------------------------

export interface MeansKpis {
  vehicles: number;
  free: number;
  engaged: number;
  /** En maintenance ou hors service : ce qui ne partira pas. */
  down: number;
  lowLines: number;
  stockLines: number;
  /** Quantité de matériel engagée sur des incidents ouverts ou clos non libérés. */
  engagedQty: number;
  /** Engagements à relever ou à libérer (relève due, incident clos). */
  attention: number;
}

export function meansKpis(vehicles: readonly VehicleCard[], stock: readonly StockEntry[], open: readonly EngagementView[]): MeansKpis {
  return {
    vehicles: vehicles.length,
    free: vehicles.filter(isFree).length,
    engaged: vehicles.filter((v) => !!v.engagement || v.status === "engaged").length,
    down: vehicles.filter((v) => v.status === "maintenance" || v.status === "out_of_service").length,
    lowLines: stock.filter(isLow).length,
    stockLines: stock.length,
    engagedQty: open.filter((e) => e.kind === "stock").reduce((n, e) => n + e.qty, 0),
    attention: open.filter((e) => e.relief || !e.incidentOpen).length,
  };
}

export interface KindRow {
  kind: VehicleKind;
  total: number;
  counts: Record<VehicleStatus, number>;
}

/** Les véhicules par catégorie et par état, les catégories les plus fournies d'abord (vides ôtées). */
export function vehiclesByKind(vehicles: readonly VehicleCard[], kinds: readonly VehicleKind[]): KindRow[] {
  return kinds
    .map((kind) => {
      const rows = vehicles.filter((v) => v.kind === kind);
      const counts = Object.fromEntries(VEHICLE_STATUS_ORDER.map((s) => [s, rows.filter((v) => v.status === s).length])) as Record<VehicleStatus, number>;
      return { kind, total: rows.length, counts };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

/** Les lignes sous leur seuil, la plus démunie d'abord (part du seuil couverte). */
export function stockShortfall(stock: readonly StockEntry[]): (StockEntry & { cover: number; missing: number })[] {
  return stock
    .filter(isLow)
    .map((s) => ({ ...s, cover: s.threshold > 0 ? s.stock / s.threshold : 1, missing: s.threshold - s.stock }))
    .sort((a, b) => a.cover - b.cover || b.missing - a.missing || a.desig.localeCompare(b.desig, "fr"));
}

/** Les moyens engagés par incident (véhicules, quantités de matériel), le plus chargé d'abord. */
export function meansByIncident(open: readonly EngagementView[]) {
  return byIncident(open.filter((e) => e.kind !== "person"));
}

// --- engagements ------------------------------------------------------------------

/** Ce qui appelle un geste sur un engagement ouvert : incident clos (à libérer) avant relève due. */
export type EngagementFlag = "closed" | "relief" | null;

export const engagementFlag = (e: EngagementView): EngagementFlag => (!e.incidentOpen ? "closed" : e.relief ? "relief" : null);

export interface EngagementsFilter {
  q: string;
  kind: "all" | "vehicle" | "stock";
  /** `attention` : relève due ou incident clos. */
  only: "all" | "attention";
  incidentId: string | "all";
}

export const NO_ENGAGEMENTS_FILTER: EngagementsFilter = { q: "", kind: "all", only: "all", incidentId: "all" };

/**
 * Les engagements ouverts de véhicules et de matériel, les plus anciens
 * d'abord (la relève d'abord), filtrés.
 */
export function openMeansEngagements(open: readonly EngagementView[], f: EngagementsFilter): EngagementView[] {
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  return open
    .filter(
      (e) =>
        e.kind !== "person" &&
        (f.kind === "all" || e.kind === f.kind) &&
        (f.only === "all" || engagementFlag(e) !== null) &&
        (f.incidentId === "all" || e.incidentId === f.incidentId) &&
        (words.length === 0 || words.every((w) => fold(`${e.label} ${e.detail} ${e.holderName} ${e.incidentLabel} ${e.mission} ${e.resourceId}`).includes(w))),
    )
    .sort((a, b) => a.assignedAt.localeCompare(b.assignedAt) || a.id.localeCompare(b.id));
}

/** Les incidents qui portent des moyens engagés, pour le filtre (libellé, nombre). */
export function engagedIncidents(open: readonly EngagementView[]): { id: string; label: string; n: number }[] {
  const out = new Map<string, { id: string; label: string; n: number }>();
  for (const e of open) {
    if (e.kind === "person") continue;
    const cur = out.get(e.incidentId) ?? { id: e.incidentId, label: e.incidentLabel, n: 0 };
    cur.n += 1;
    out.set(e.incidentId, cur);
  }
  return [...out.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "fr"));
}

/** Les engagements passés d'un véhicule (libérés), du plus récent au plus ancien. */
export function pastEngagements(engagements: readonly EngagementView[]): EngagementView[] {
  return engagements.filter((e) => e.status === "released").sort((a, b) => (b.releasedAt ?? "").localeCompare(a.releasedAt ?? ""));
}

/** Heures cumulées sur incident (engagements clos et en cours) : l'usure d'un véhicule. */
export const hoursOnIncidents = (engagements: readonly EngagementView[]) => engagements.reduce((n, e) => n + Math.max(0, e.hours), 0);
