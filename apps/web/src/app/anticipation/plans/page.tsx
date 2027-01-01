import { Suspense } from "react";
import { PlansDashboard } from "./_parts/PlansDashboard";

/** Registre des plans (`?plan=`, ou `?aleas=&region=` depuis un manque). `useSearchParams` demande une frontière de chargement. */
export default function PlansPage() {
  return (
    <Suspense fallback={null}>
      <PlansDashboard />
    </Suspense>
  );
}
