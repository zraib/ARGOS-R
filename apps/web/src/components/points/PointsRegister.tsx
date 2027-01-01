"use client";

import { useEffect, useState } from "react";
import { FilterChips } from "@/components/console";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { PointCard } from "@/components/points/PointCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { POINT_AUDIENCES, latestPoints, type PointAudience } from "@/lib/points";
import { useArgos, useModules } from "@/lib/store";

/** Tous les points des opérations que ce compte voit, du plus récent au plus ancien. */
export function PointsRegister({ focus, scope }: { focus?: string | null; /** L'opération suivie : ses points seulement. */ scope?: string | null }) {
  const p = useModules().points;
  const loading = useModules().conduite.loading;
  const board = useArgos((s) => s.pointsBoard);
  const [audience, setAudience] = useState<"all" | PointAudience>("all");
  const ready = board !== null;
  // La cloche mène à un point précis : on l'amène sous les yeux.
  useEffect(() => {
    if (ready && focus) document.getElementById(focus)?.scrollIntoView({ block: "center" });
  }, [ready, focus]);
  if (!board) return <EmptyState carte label={loading} />;
  if (board.points.length === 0) {
    return (
      <EmptyState carte label={p.empty}>
        <span className="mx-auto mt-1 block max-w-md text-fg-3">{p.empty_hint}</span>
      </EmptyState>
    );
  }
  const points = scope ? board.points.filter((x) => x.incidentId === scope) : board.points;
  if (points.length === 0) return <ScopeEmpty />;
  const count = (a: PointAudience) => points.filter((x) => x.audience === a).length;
  // Une autorité civile ne reçoit que les points qui lui sont destinés : rien à trier.
  const both = POINT_AUDIENCES.every((a) => count(a) > 0);
  const shown = points.filter((x) => audience === "all" || x.audience === audience);
  return (
    <div className="flex flex-col gap-3">
      {both && (
        <FilterChips
          label={p.filter}
          value={audience}
          onChange={(v) => setAudience(v as typeof audience)}
          options={[{ value: "all", label: p.filter_all, count: points.length }, ...POINT_AUDIENCES.map((a) => ({ value: a, label: p.audience[a], count: count(a) }))]}
        />
      )}
      <ul className="grid gap-3 xl:grid-cols-2">
        {shown.map((x) => (
          <li key={x.id} className="flex min-w-0 flex-col [&>article]:flex-1">
            <PointCard point={x} latest={latestPoints(board, x.incidentId).includes(x)} withIncident highlight={x.id === focus} />
          </li>
        ))}
      </ul>
    </div>
  );
}
