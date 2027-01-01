import { Suspense } from "react";
import { FireWorkspace } from "./_parts/FireWorkspace";

/** Simulateur de feu de forêt (`?scenario=` : jouer l'hypothèse d'une fiche du registre). `useSearchParams` demande une frontière de chargement. */
export default function SimulationFeuxPage() {
  return (
    <Suspense fallback={null}>
      <FireWorkspace />
    </Suspense>
  );
}
