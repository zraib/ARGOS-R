"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TracingRow } from "@/components/tracings/TracingRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { sortTracings } from "@/lib/tracings";
import { useOpens } from "@/lib/useNavContext";

/** Ce qui est tracé pour une opération, à côté de sa carte : une ligne y montre le sien. Qui trace va sur la carte entière. */
export function IncidentTracings({ incidentId, className = "" }: { incidentId: string; className?: string }) {
  const c = useModules().traces;
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const board = useArgos((s) => s.tracingsBoard);
  const load = useArgos((s) => s.loadTracings);
  const select = useArgos((s) => s.select);
  const selected = useArgos((s) => (s.selMarker?.kind === "trace" ? s.selMarker.id : null));
  const openTool = useArgos((s) => s.openTracingTool);
  useEffect(() => {
    void load();
  }, [load]);
  const rows = sortTracings((board?.tracings ?? []).filter((t) => t.incidentId === incidentId));
  const draws = board?.drawsFor.includes(incidentId) ?? false;
  return (
    <Panel
      title={c.incident.title}
      className={className}
      flush
      actions={
        draws && mapOpen ? (
          <button
            type="button"
            className="btn-primaire cible-tactile whitespace-nowrap text-sm"
            onClick={() => {
              openTool(incidentId);
              router.push(HREF.map);
            }}
          >
            <Icon path={UI_ICONS.pencil} size={14} />
            {c.incident.draw}
          </button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <div className="p-4"><EmptyState label={c.incident.empty} /></div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((t) => (
            <li key={t.id}>
              <TracingRow tracing={t} all={board?.tracings ?? []} on={selected === t.id} className="px-4 py-3" onOpen={mapOpen ? () => select("trace", t.id) : undefined} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
