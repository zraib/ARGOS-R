"use client";

import { MapWorkspace } from "@/components/map/MapWorkspace";

// Le simulateur se joue sur la carte opérationnelle : même espace de travail,
// ouvert d'entrée sur son panneau.
export default function SimulationFeuxPage() {
  return <MapWorkspace initialPanel="fire" />;
}
