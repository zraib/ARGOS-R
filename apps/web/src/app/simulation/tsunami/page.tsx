import { Suspense } from "react";
import { TsunamiWorkspace } from "./_parts/TsunamiWorkspace";

/** Simulateur de tsunami (`?scenario=` : jouer l'hypothèse d'une fiche du registre). `useSearchParams` demande une frontière de chargement. */
export default function SimulationTsunamiPage() {
  return (
    <Suspense fallback={null}>
      <TsunamiWorkspace />
    </Suspense>
  );
}
