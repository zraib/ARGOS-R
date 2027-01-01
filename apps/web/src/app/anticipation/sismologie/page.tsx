"use client";

import { Suspense } from "react";
import { SeismicDashboard } from "@/components/anticipation/SeismicDashboard";

/** Sismologie (`?seisme=`, `?vue=monde`). `useSearchParams` demande une frontière de chargement. */
export default function SeismologiePage() {
  return (
    <Suspense fallback={null}>
      <SeismicDashboard />
    </Suspense>
  );
}
