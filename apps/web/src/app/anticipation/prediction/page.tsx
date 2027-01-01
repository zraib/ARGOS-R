"use client";

import { Suspense } from "react";
import { ForecastDashboard } from "@/components/anticipation/ForecastDashboard";

/** Prévisions d'une région (`?region=`). `useSearchParams` demande une frontière de chargement. */
export default function PredictionPage() {
  return (
    <Suspense fallback={null}>
      <ForecastDashboard />
    </Suspense>
  );
}
