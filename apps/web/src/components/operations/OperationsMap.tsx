"use client";

import { useMemo } from "react";
import { MapFragment } from "@/components/operations/MapFragment";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

export interface MapFigure {
  key: string;
  label: string;
  value: string;
  alert?: boolean;
}

const LAYERS = ["incidents"] as const;
const SHOWS = ["inc"] as const;

/** La carte de l'accueil d'Opérations : les opérations seules. Un repère choisi ouvre sa ligne dans la liste d'à côté. */
export function OperationsMap({ operations, figures, className }: { operations: readonly Incident[]; figures: readonly MapFigure[]; className?: string }) {
  const p = useModules().pilotage.list;
  const frame = useMemo(() => operations.flatMap((i) => (i.ll ? [i.ll] : [])), [operations]);
  return (
    <MapFragment label={p.map} frame={frame} layers={LAYERS} shows={SHOWS} className={className}>
      <dl className={`absolute start-3 top-3 flex items-stretch rounded-xl px-1 py-2 ${MAP_SURFACE}`}>
        {figures.map((f, k) => (
          <div key={f.key} className={`flex flex-col-reverse px-2.5 ${k > 0 ? "border-s border-line" : ""}`}>
            <dt className="text-[11px] leading-tight text-fg-2">{f.label}</dt>
            <dd className={`text-lg font-semibold leading-tight tabular-nums ${f.alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </MapFragment>
  );
}
