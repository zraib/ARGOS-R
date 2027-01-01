"use client";

// ============================================================================
// IRIS — la carte de l'accueil d'Opérations (ADR 0089)
//
// La carte opérationnelle elle-même, réduite aux opérations : mêmes repères,
// même sélection. Un repère choisi ouvre sa ligne dans la liste d'à côté ; le
// reste (moyens, tracés, dessin) est à un geste, sur la carte entière.
// ============================================================================

import { useEffect, useLayoutEffect, useMemo } from "react";
import { ZoomButtons } from "@/components/map/ops/ViewControls";
import { MapCanvas } from "@/components/map/parts/MapCanvas";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { NAV_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

export interface MapFigure {
  key: string;
  label: string;
  value: string;
  alert?: boolean;
}

export function OperationsMap({ operations, figures, className = "" }: { operations: readonly Incident[]; figures: readonly MapFigure[]; className?: string }) {
  const p = useModules().pilotage.list;
  const overviewOnly = useArgos((s) => s.overviewOnly);
  const openOnBase = useArgos((s) => s.openOnBase);
  const clearSelection = useArgos((s) => s.clearSelection);
  const frame = useMemo(() => operations.flatMap((i) => (i.ll ? [i.ll] : [])), [operations]);
  useLayoutEffect(() => {
    overviewOnly(true);
    openOnBase(false);
    return () => overviewOnly(false);
  }, [overviewOnly, openOnBase]);
  // Ce qui était choisi sur la carte entière (un hôpital, un tracé) n'est pas sur celle-ci.
  useEffect(() => {
    const sel = useArgos.getState().selMarker;
    if (sel && sel.kind !== "inc") clearSelection();
  }, [clearSelection]);
  return (
    <section aria-label={p.map} className={`carte carte-page relative isolate overflow-hidden ${className}`}>
      <MapCanvas bare frame={frame} />
      <div className="pointer-events-none absolute inset-0 z-10">
        <dl className={`absolute start-3 top-3 flex items-stretch rounded-xl px-1 py-2 ${MAP_SURFACE}`}>
          {figures.map((f, k) => (
            <div key={f.key} className={`flex flex-col-reverse px-2.5 ${k > 0 ? "border-s border-line" : ""}`}>
              <dt className="text-[11px] leading-tight text-fg-2">{f.label}</dt>
              <dd className={`text-lg font-semibold leading-tight tabular-nums ${f.alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{f.value}</dd>
            </div>
          ))}
        </dl>
        <ScreenLink href={HREF.map} className={`pointer-events-auto absolute bottom-3 start-3 inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-fg transition-colors hover:bg-surface-3 max-lg:h-11 ${MAP_SURFACE}`}>
          <Icon path={NAV_ICONS.map} size={16} className="text-sec" />
          {p.open_map}
        </ScreenLink>
        <div className="absolute bottom-3 end-3">
          <ZoomButtons />
        </div>
      </div>
    </section>
  );
}
