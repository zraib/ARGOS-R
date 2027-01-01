"use client";

import { useMemo } from "react";
import { DamagePanel } from "@/components/damage/DamagePanel";
import { useDamageBoards } from "@/components/damage/useDamage";
import { HazardPanel } from "@/components/incidents/hazard/HazardPanel";
import { MapFragment } from "@/components/operations/MapFragment";
import { IncidentTracings } from "@/components/tracings/IncidentTracings";
import type { LngLat } from "@/lib/map/vue";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { mayRead } from "@/lib/permissions";
import { circleRing } from "@/lib/tracings";
import type { Incident } from "@/lib/types";
import { useOpens } from "@/lib/useNavContext";

const LAYERS = ["incidents", "tracings", "sketches", "damage", "missions", "trackers"] as const;
const SHOWS = ["inc", "trace", "damage"] as const;

/** Le terrain d'une opération : sa carte, ce qui y est tracé, ce qui y est détruit, et les distances à tenir quand le danger est NRBC. */
export function FieldPart({ incident }: { incident: Incident }) {
  const c = useModules().journal.map;
  useDamageBoards();
  const mapOpen = useOpens()(HREF.map);
  const board = useArgos((s) => s.tracingsBoard);
  const failed = useArgos((s) => s.tracingsFailed);
  const reads = useArgos((s) => mayRead(s.permissions, "tracings:view"));
  const select = useArgos((s) => s.select);
  const damage = useArgos((s) => s.damageBoard);
  const damageStatus = useArgos((s) => s.damageStatus);
  const settled = (board !== null || failed || !reads) && (damage !== null || damageStatus === "denied" || damageStatus === "error");
  const { id, ll, subIncidents } = incident;
  // Le cadre attend les tracés : posé trop tôt, il laisserait dehors un barrage à vingt kilomètres.
  const frame = useMemo<LngLat[] | undefined>(
    () =>
      settled
        ? [
            ...(ll ? [[ll[0], ll[1]] as LngLat] : []),
            ...(subIncidents ?? []).flatMap((s) => (s.ll ? [[s.ll[0], s.ll[1]] as LngLat] : [])),
            ...(board?.tracings ?? [])
              .filter((t) => t.incidentId === id && t.state !== "lifted")
              .flatMap((t) => (t.radiusM && t.points[0] ? circleRing([t.points[0][0], t.points[0][1]], t.radiusM) : t.points.map((p) => [p[0], p[1]] as LngLat))),
            ...(damage?.assessments ?? []).flatMap((d) => (d.incidentId === id && d.ll ? [[d.ll[0], d.ll[1]] as LngLat] : [])),
          ]
        : undefined,
    [settled, board, damage, id, ll, subIncidents],
  );
  return (
    <div className="flex flex-col gap-4">
      {(incident.type === "nrbc" || incident.nrbc) && <HazardPanel incident={incident} />}
      <div className={`grid gap-4 ${mapOpen ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]" : ""}`}>
        {mapOpen && (
          <MapFragment
            label={c.label}
            frame={frame}
            closest={12}
            layers={LAYERS}
            shows={SHOWS}
            className="h-[340px] lg:h-[calc(100dvh-26rem)] lg:min-h-[420px]"
            // La carte entière s'ouvre sur ce qu'on regardait ; à défaut, sur l'opération.
            onOpen={() => {
              if (!useArgos.getState().selMarker) select("inc", id);
            }}
          />
        )}
        <div className="flex min-w-0 flex-col gap-4 lg:self-start">
          <IncidentTracings incidentId={id} />
          <DamagePanel incident={incident} />
        </div>
      </div>
    </div>
  );
}
