"use client";

// ============================================================================
// IRIS — un morceau de la carte opérationnelle, dans un écran (ADR 0089, 0090)
//
// La carte elle-même, réduite à ce dont l'écran parle : mêmes repères, même
// sélection. Le reste (moyens, couches, dessin) est à un geste, sur la carte
// entière, qui s'ouvre sur ce qu'on regardait.
// ============================================================================

import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { ZoomButtons } from "@/components/map/ops/ViewControls";
import { MapCanvas } from "@/components/map/parts/MapCanvas";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { NAV_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import type { LngLat } from "@/lib/map/vue";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { LayerState } from "@/lib/store/shared";
import type { MarkerKind } from "@/lib/types";

export function MapFragment({
  label,
  frame,
  closest,
  layers,
  shows,
  onOpen,
  className = "",
  children,
}: {
  label: string;
  /** Les points que la carte cadre d'elle-même ; absent tant qu'ils ne sont pas tous connus. */
  frame?: readonly LngLat[];
  /** Jusqu'où ce cadre s'approche ; une région, sans autre demande. */
  closest?: number;
  /** Les couches montrées, et elles seules. Une constante : elle sert de dépendance. */
  layers: readonly (keyof LayerState)[];
  /** Ce qui peut rester choisi en arrivant ; le reste n'est pas sur ce morceau. */
  shows: readonly MarkerKind[];
  onOpen?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const p = useModules().pilotage.list;
  const overviewOnly = useArgos((s) => s.overviewOnly);
  const openOnBase = useArgos((s) => s.openOnBase);
  const clearSelection = useArgos((s) => s.clearSelection);
  useLayoutEffect(() => {
    overviewOnly(layers);
    openOnBase(false);
    return () => overviewOnly(null);
  }, [overviewOnly, openOnBase, layers]);
  useEffect(() => {
    const sel = useArgos.getState().selMarker;
    if (sel && !shows.includes(sel.kind)) clearSelection();
  }, [clearSelection, shows]);
  return (
    <section aria-label={label} className={`carte carte-page relative isolate overflow-hidden ${className}`}>
      <MapCanvas bare frame={frame} closest={closest} />
      <div className="pointer-events-none absolute inset-0 z-10">
        {children}
        <ScreenLink href={HREF.map} onClick={onOpen} className={`pointer-events-auto absolute bottom-3 start-3 inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-fg transition-colors hover:bg-surface-3 max-lg:h-11 ${MAP_SURFACE}`}>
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
