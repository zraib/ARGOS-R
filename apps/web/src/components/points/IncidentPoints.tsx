"use client";

import { useEffect, useState } from "react";
import { PointCard } from "@/components/points/PointCard";
import { PointComposer } from "@/components/points/PointComposer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { HREF } from "@/lib/nav";
import { UI_ICONS } from "@/lib/icons";
import { latestPoints } from "@/lib/points";
import { useArgos, useModules } from "@/lib/store";
import { ScreenLink } from "@/components/ui/ScreenLink";

/** Sur la fiche d'un incident : le dernier point de chaque lecteur, et de quoi écrire le suivant. */
export function IncidentPoints({ incidentId }: { incidentId: string }) {
  const p = useModules().points;
  const board = useArgos((s) => s.pointsBoard);
  const load = useArgos((s) => s.loadPoints);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    void load();
  }, [load]);
  const last = latestPoints(board, incidentId);
  const writes = board?.writesFor.includes(incidentId) ?? false;
  if (!writes && last.length === 0) return null;
  return (
    <Panel
      title={p.title}
      actions={
        <>
          {last.length > 0 && <ScreenLink href={HREF.reports} className="btn-discret cible-tactile text-xs">{p.all}</ScreenLink>}
          {writes && (
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => setWriting(true)}>
              <Icon path={UI_ICONS.edit} size={14} />
              {p.write}
            </button>
          )}
        </>
      }
    >
      {last.length === 0 ? (
        <EmptyState label={p.empty_mine} />
      ) : (
        <div className={`grid gap-3 ${last.length > 1 ? "xl:grid-cols-2" : ""}`}>
          {last.map((x) => <PointCard key={x.id} point={x} latest />)}
        </div>
      )}
      {writing && <PointComposer incidentId={incidentId} onClose={() => setWriting(false)} />}
    </Panel>
  );
}
