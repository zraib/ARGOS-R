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

/** Sur la fiche d'un incident : ce qui est tracé pour lui, et le chemin vers la carte pour en tracer d'autres. */
export function IncidentTracings({ incidentId }: { incidentId: string }) {
  const c = useModules().traces;
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const board = useArgos((s) => s.tracingsBoard);
  const load = useArgos((s) => s.loadTracings);
  const select = useArgos((s) => s.select);
  const openTool = useArgos((s) => s.openTracingTool);
  useEffect(() => {
    void load();
  }, [load]);
  const rows = sortTracings((board?.tracings ?? []).filter((t) => t.incidentId === incidentId));
  const draws = board?.drawsFor.includes(incidentId) ?? false;
  if (!draws && rows.length === 0) return null;
  return (
    <Panel
      title={c.incident.title}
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
            <Icon path={UI_ICONS.map} size={14} />
            {c.incident.draw}
          </button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <EmptyState label={c.incident.empty} />
      ) : (
        <ul className="-mx-4 -my-3 divide-y divide-line sm:grid sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-3">
          {rows.map((t) => (
            <li key={t.id}>
              <TracingRow
                tracing={t}
                all={board?.tracings ?? []}
                className="px-4 py-3"
                onOpen={mapOpen ? () => {
                  select("trace", t.id);
                  router.push(HREF.map);
                } : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
