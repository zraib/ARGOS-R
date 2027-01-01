"use client";

// ============================================================================
// IRIS — les travaux d'une opération, dans sa fiche (ADR 0095)
//
// Ce que la logistique a commandé pour elle, le plus pressé d'abord. Un bon
// s'ouvre ici même ; celui qui en donne en ouvre un, l'opération déjà inscrite.
// ============================================================================

import { useState } from "react";
import { OrderComposer } from "@/components/bons/OrderComposer";
import { OrderDue, StatusPill, useOrderDesk } from "@/components/bons/OrderParts";
import { OrderRecord } from "@/components/bons/OrderRecord";
import { useOrders, useReadsOrders } from "@/components/bons/useOrders";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useMyPermissions } from "@/lib/usePermissions";
import { isOrderClosed } from "@/lib/workorders";

export function OperationWorks({ incident }: { incident: Pick<Incident, "id" | "st"> }) {
  const reads = useReadsOrders();
  return reads ? <Works incident={incident} /> : null;
}

function Works({ incident }: { incident: Pick<Incident, "id" | "st"> }) {
  const m = useModules();
  const b = m.bons;
  const showToast = useArgos((s) => s.showToast);
  const { desk, unitId } = useOrderDesk();
  const mayGive = hasPermission(useMyPermissions(), "workorders:create") && incident.st !== "closed" && (desk === "logistics" || unitId !== null);
  const { data, retry } = useOrders({ incidentId: incident.id });
  const [giving, setGiving] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const running = (data ?? []).filter((o) => !isOrderClosed(o.status));
  const shown = data?.find((o) => o.id === open);
  return (
    <Panel
      title={b.works.title}
      flush
      actions={
        mayGive && (
          <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setGiving(true)}>
            <Icon path={UI_ICONS.plus} size={14} />
            {desk === "unit" ? b.ask.title : b.give.title}
          </button>
        )
      }
    >
      {running.length === 0 ? (
        <div className="p-4"><EmptyState label={data ? b.works.none : m.conduite.loading} /></div>
      ) : (
        <ul className="divide-y divide-line">
          {running.map((o) => (
            <li key={o.id}>
              <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-start hover:bg-surface-2" onClick={() => setOpen(o.id)}>
                <span className="min-w-0 flex-1 basis-56">
                  <bdi className="block break-words text-[13px] font-medium leading-snug text-fg">{o.subject}</bdi>
                  <bdi className="block text-xs text-fg-2">{o.unit}</bdi>
                </span>
                <span className="text-xs text-fg-2"><OrderDue order={o} /></span>
                <StatusPill order={o} size="sm" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {(data?.length ?? 0) > 0 && (
        <ScreenLink href={`${HREF.workorders}?incident=${encodeURIComponent(incident.id)}`} className="flex min-h-11 items-center gap-1 border-t border-line px-4 py-2.5 text-[13px] font-medium text-sec underline-offset-2 hover:underline">
          {b.works.all}
        </ScreenLink>
      )}
      {giving && (
        <OrderComposer
          forIncident={incident.id}
          onClose={() => setGiving(false)}
          onSaved={(said) => {
            setGiving(false);
            showToast(said);
            retry();
          }}
        />
      )}
      {shown && <OrderRecord order={shown} onClose={() => setOpen(null)} onChanged={retry} />}
    </Panel>
  );
}
