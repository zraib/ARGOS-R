"use client";

import { type ReactNode } from "react";
import { MICRO } from "@/app/operations/incidents/_parts/shared";

/** Ligne libellé / valeur. */
export function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={`mb-0.5 ${MICRO}`}>{label}</dt>
      <dd className="break-words text-fg">{value}</dd>
    </div>
  );
}
