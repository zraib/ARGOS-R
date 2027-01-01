import { Suspense } from "react";
import { ScenariosDashboard } from "./_parts/ScenariosDashboard";

/** Registre des scénarios (`?scenario=`, ou `?aleas=&region=` depuis un manque). `useSearchParams` demande une frontière de chargement. */
export default function ScenariosPage() {
  return (
    <Suspense fallback={null}>
      <ScenariosDashboard />
    </Suspense>
  );
}
