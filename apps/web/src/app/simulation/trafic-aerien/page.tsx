"use client";

import { AircraftPanel } from "@/components/map/AircraftPanel";
import { SimWorkspace } from "@/components/simulation/SimWorkspace";
import { UI_ICONS } from "@/lib/icons";
import { useDict, useModules } from "@/lib/store";

/**
 * Le suivi aérien, dans le même habillage que les modèles : la carte, et le
 * panneau des aéronefs suivis. Rien n'y est simulé ; seule la position entre
 * deux contacts est extrapolée, et la carte le dit.
 */
export default function SimulationTraficAerienPage() {
  const t = useDict();
  const c = useModules().carte;
  return (
    <SimWorkspace title={t.acft_panel} icon={UI_ICONS.plane} note={c.sim_note_air} observed>
      <AircraftPanel />
    </SimWorkspace>
  );
}
