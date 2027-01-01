// ============================================================================
// IRIS — les lieux de la station qu'un séisme peut secouer (ADR 0104)
//
// Les chefs-lieux de province, puis les hôpitaux, les unités là où elles sont
// et les abris à leur commune : ce que le panneau mesure, et ce que la fiche
// garde. Les villes ne sont pas comptées : le chef-lieu parle pour sa province.
// ============================================================================

import { provinceLL } from "@/lib/geo";
import type { QuakeSite } from "@/lib/quake/result";
import { stationPlaces, type StationRegisters } from "@/lib/sim/places";
import type { ArgosState } from "@/lib/store";

type Registers = StationRegisters & Pick<ArgosState, "provinces">;

export function quakeSites(st: Registers): QuakeSite[] {
  return [
    ...st.provinces.map((p): QuakeSite => ({ kind: "province", id: p.v, name: p.v, region: p.region, ll: provinceLL(p) })),
    ...stationPlaces(st).flatMap((p): QuakeSite[] => (p.kind === "city" ? [] : [{ kind: p.kind, id: p.id, name: p.nom, ll: p.ll }])),
  ];
}
