import { Suspense } from "react";
import { FloodWorkspace } from "./_parts/FloodWorkspace";

/** Simulateur de crue (`?scenario=` : jouer l'hypothèse d'une fiche du registre ; `?station=` : partir d'une station suivie). `useSearchParams` demande une frontière de chargement. */
export default function SimulationCruesPage() {
  return (
    <Suspense fallback={null}>
      <FloodWorkspace />
    </Suspense>
  );
}
