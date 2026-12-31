"use client";

// ============================================================================
// IRIS — les bons de travail d'une unité, dans sa fiche et dans celle de son parc
//
// Le responsable y retrouve ce qu'on lui confie, le fait avancer, et demande un
// travail à la logistique. Un centre qui lit la fiche y voit la même liste.
// ============================================================================

import { useState } from "react";
import { OrderComposer } from "@/components/bons/OrderComposer";
import { OrderCard, useOrderDesk } from "@/components/bons/OrderParts";
import { OrderRecord } from "@/components/bons/OrderRecord";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { useArgos, useModules } from "@/lib/store";
import type { Reading } from "@/lib/useReading";
import { useMyPermissions } from "@/lib/usePermissions";
import type { WorkOrder } from "@/lib/workorders";
import { ScreenLink } from "@/components/ui/ScreenLink";

export function UnitOrders({ unitId, orders }: { unitId: string; orders: Reading<WorkOrder[]> }) {
  const m = useModules();
  const b = m.bons;
  const showToast = useArgos((s) => s.showToast);
  const { unitId: mine } = useOrderDesk();
  const mayAsk = hasPermission(useMyPermissions(), "workorders:create") && mine === unitId;
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { data, status, retry } = orders;
  const shown = data?.find((o) => o.id === open);

  if (!data)
    return (
      <EmptyState carte label={status === "error" ? m.conduite.load_failed : m.conduite.loading}>
        {status === "error" && (
          <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={retry}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        )}
      </EmptyState>
    );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {mayAsk && (
          <button type="button" className="btn-primaire cible-tactile text-sm" onClick={() => setAsking(true)}>
            <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
            {b.ask.title}
          </button>
        )}
        <ScreenLink href={HREF.workorders} className="btn-discret cible-tactile text-sm">
          <Icon path={NAV_ICONS.dis} size={14} />
          {b.tab_all}
        </ScreenLink>
      </div>
      {data.length === 0 ? (
        <EmptyState carte label={b.tab_empty} />
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((o) => (
            <li key={o.id}>
              <OrderCard order={o} status unit={false} onOpen={() => setOpen(o.id)} />
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <OrderComposer
          onClose={() => setAsking(false)}
          onSaved={(said) => {
            setAsking(false);
            showToast(said);
            retry();
          }}
        />
      )}
      {shown && <OrderRecord order={shown} onClose={() => setOpen(null)} onChanged={retry} />}
    </>
  );
}
