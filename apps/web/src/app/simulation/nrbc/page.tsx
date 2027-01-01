import { Suspense } from "react";
import { PlumeWorkspace } from "./_parts/PlumeWorkspace";

/** Simulateur de panache chimique (`?scenario=` : jouer l'hypothèse d'une fiche du registre). `useSearchParams` demande une frontière de chargement. */
export default function SimulationNrbcPage() {
  return (
    <Suspense fallback={null}>
      <PlumeWorkspace />
    </Suspense>
  );
}
