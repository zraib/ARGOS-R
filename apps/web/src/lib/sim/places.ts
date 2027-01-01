// ============================================================================
// IRIS — les lieux de la station qu'un phénomène simulé peut atteindre
//
// Les hôpitaux, les unités là où elles sont, les abris à leur commune, les
// villes : la même liste pour le feu, la crue et le séisme, qui la mesurent
// chacun à sa façon.
//
// Un lieu porte l'identifiant de sa fiche, jamais son nom : une quarantaine
// d'hôpitaux s'appellent « Hôpital Mohammed V ». Son nom dit aussi sa ville
// quand il ne la dit pas déjà : c'est lui que l'on lit dans une liste, puis sur
// la fiche d'un scénario, loin de la carte.
// Pur.
// ============================================================================

import { shelterPosition } from "@/lib/ai/opsnetAffecteur";
import { unitsInPlace } from "@/lib/engagements";
import type { SpreadPoi } from "@/lib/sim/spread";
import type { ArgosState } from "@/lib/store";

export type StationRegisters = Pick<ArgosState, "hospitals" | "units" | "incidents" | "engagements" | "shelters" | "cities">;

const placed = <T extends { ll?: [number, number] }>(items: readonly T[]): (T & { ll: [number, number] })[] =>
  items.filter((x): x is T & { ll: [number, number] } => Array.isArray(x.ll) && x.ll.length === 2);

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** « Hôpital Mohammed V, Taroudant » ; un nom qui dit déjà sa ville reste tel quel. */
export function placeName(nom: string, ville?: string): string {
  const town = ville?.trim();
  return town && !fold(nom).includes(fold(town)) ? `${nom}, ${town}` : nom;
}

/** Les lieux de la station, chacun avec l'identifiant de sa fiche. */
export function stationPlaces(st: StationRegisters): SpreadPoi[] {
  return [
    ...placed(st.hospitals).map((h): SpreadPoi => ({ id: `h:${h.id}`, kind: "hospital", nom: placeName(h.nom, h.ville), ll: h.ll })),
    ...unitsInPlace(placed(st.units), st.incidents, st.engagements).map((u): SpreadPoi => ({ id: `u:${u.id}`, kind: "unit", nom: u.nom, ll: u.ll })),
    ...st.shelters.flatMap((a): SpreadPoi[] => {
      const ll = shelterPosition(a, st.cities);
      return ll ? [{ id: `a:${a.id}`, kind: "shelter", nom: placeName(a.nom, a.ville), ll }] : [];
    }),
    ...st.cities.map((c): SpreadPoi => ({ id: `c:${c.v}`, kind: "city", nom: c.v, ll: c.ll })),
  ];
}
