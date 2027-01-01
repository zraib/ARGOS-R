// ============================================================================
// lib/map/place.ts — où est l'élément choisi sur la carte
// ============================================================================

import type { ArgosState } from "@/lib/store";
import { unitsInPlace } from "@/lib/engagements";
import { fieldLL } from "@/lib/map/markers";
import type { MapSelection } from "@/lib/types";

type Sources = Pick<ArgosState, "incidents" | "units" | "engagements" | "hospitals" | "morgues" | "shelters" | "movements" | "aircraft" | "posts" | "fieldHosps" | "trackers" | "sketchesBoard" | "damageBoard">;

/** La position d'un élément choisi ; `null` s'il n'en a pas, ou s'il n'est pas encore lu. Un tracé n'a pas UN lieu. */
export function placeOf(sel: MapSelection | null, st: Sources): [number, number] | null {
  if (!sel) return null;
  const { kind, id } = sel;
  switch (kind) {
    case "inc":
      return st.incidents.find((i) => i.id === id)?.ll ?? null;
    case "unit":
      return unitsInPlace(st.units.filter((u) => u.id === id), st.incidents, st.engagements)[0]?.ll ?? null;
    case "hosp":
      return st.hospitals.find((h) => h.id === id)?.ll ?? null;
    case "morgue":
      return st.morgues.find((x) => x.id === id)?.ll ?? null;
    case "shelter":
      return st.shelters.find((x) => x.id === id)?.ll ?? null;
    case "veh":
      return st.movements.find((x) => x.id === id)?.position?.ll ?? null;
    case "acft":
      return st.aircraft.find((x) => x.aircraft.id === id)?.position?.ll ?? null;
    case "post":
      return st.posts.find((x) => x.id === id)?.ll ?? null;
    case "track":
      return st.trackers.find((x) => x.id === id)?.last?.ll ?? null;
    case "damage": {
      const at = st.damageBoard?.assessments.find((x) => x.id === id)?.ll;
      return at ? [at[0], at[1]] : null;
    }
    case "sketch": {
      const s = st.sketchesBoard?.sketches.find((x) => x.id === id);
      // Un trait ou une zone n'est pas UN lieu : sa fiche ne propose pas de mesurer depuis là.
      const at = s && (s.kind === "point" || s.kind === "text" || s.kind === "circle") ? s.points[0] : undefined;
      return at ? (at as [number, number]) : null;
    }
    case "field": {
      const f = st.fieldHosps.find((x) => x.nom === id);
      return f ? fieldLL(f) : null;
    }
    default:
      return null;
  }
}
