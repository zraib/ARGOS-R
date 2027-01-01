import { Suspense } from "react";
import { QuakeWorkspace } from "./_parts/QuakeWorkspace";

/** Simulateur de séisme (`?scenario=` : jouer l'hypothèse d'une fiche du registre). `useSearchParams` demande une frontière de chargement. */
export default function SimulationSeismePage() {
  return (
    <Suspense fallback={null}>
      <QuakeWorkspace />
    </Suspense>
  );
}
