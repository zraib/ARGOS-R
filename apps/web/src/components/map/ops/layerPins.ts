import { aircraftPin, convoyPin, damagePin, healthPin, incidentPin, morguePin, postPin, shelterPin, trackPin, unitPin } from "@/lib/map/markers";
import type { PinSpec } from "@/lib/map/pins";
import { POST_FILL } from "@/lib/posts";
import type { LayerState } from "@/lib/store";

const op = (st: "prog" | "closed") => incidentPin({ id: "", titre: "", type: "", sev: "high", st }, undefined);
/** Le repère que pose chaque couche ; absent pour celles qui tracent des lignes. */
export const LAYER_PIN: Partial<Record<keyof LayerState, PinSpec>> = {
  incidents: op("prog"),
  closedOps: op("closed"),
  posts: postPin("PC", POST_FILL.pct_operations),
  units: unitPin({ id: "", nom: "", corps: "far" }),
  vehicles: convoyPin({ id: "", delayMin: 0, position: { source: "tracker" } }),
  trackers: trackPin({ label: "", civil: false, old: false, headingDeg: 0 }),
  aircraft: aircraftPin("", "helicopter", "airborne", 0),
  hospitals: healthPin("mil"),
  hospitalsCiv: healthPin("civ"),
  field: healthPin("mil_field"),
  damage: damagePin({ kind: "housing", habitability: "no", building: "" }),
  shelters: shelterPin({ nom: "", capacity: 10, occupants: 0, side: "civil" }),
  morgues: morguePin({ nom: "", statut: "op" }, "civil"),
};
