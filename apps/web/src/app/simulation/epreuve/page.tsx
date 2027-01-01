import { Suspense } from "react";
import { TrialDesk } from "./_parts/TrialDesk";

/** Épreuve des moyens (`?region=&injured=&urgent=&dead=&sheltered=&units=`). `useSearchParams` demande une frontière de chargement. */
export default function TrialPage() {
  return (
    <Suspense fallback={null}>
      <TrialDesk />
    </Suspense>
  );
}
