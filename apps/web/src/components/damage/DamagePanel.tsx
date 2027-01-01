"use client";

import { useState } from "react";
import { PinIcon } from "@/components/map/PinIcon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HAB_ORDER } from "@/lib/damage";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { damagePin } from "@/lib/map/markers";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { DamageRecord } from "./DamageRecord";
import { FollowUps } from "./FollowUps";
import { useDamage, type DamageWindow } from "./useDamage";

/** Les dommages d'une opération, dans sa fiche : combien, dans quel état, et ce qui reste à faire. */
export function DamagePanel({ incident }: { incident: Incident }) {
  const m = useModules();
  const c = m.conduite.damage;
  const { n } = useFormat();
  const openCommand = useArgos((s) => s.openCommand);
  const { board, list, todo } = useDamage(incident.id);
  const [open, setOpen] = useState<Partial<DamageWindow> & { id: string } | null>(null);
  if (!board) return null;
  const records = board.canRecord && incident.st !== "closed";
  return (
    <Panel
      title={c.record_list}
      flush
      actions={
        records && (
          <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => openCommand({ kind: "damage", incidentId: incident.id })}>
            <Icon path={UI_ICONS.plus} size={14} />
            {c.at_map}
          </button>
        )
      }
    >
      {list.length === 0 ? (
        <div className="p-4"><EmptyState label={c.record_empty} /></div>
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line px-4 py-3">
            {HAB_ORDER.map((h) => (
              <li key={h} className="flex items-center gap-2 text-[13px] text-fg-2">
                <PinIcon spec={damagePin({ kind: "housing", habitability: h, building: "" })} size={20} />
                <span className="font-semibold tabular-nums text-fg">{n(list.filter((d) => d.habitability === h).length)}</span>
                {c.states.any[h].toLocaleLowerCase()}
              </li>
            ))}
          </ul>
          {incident.st !== "closed" && <FollowUps todo={todo} shown={4} onOpen={(id) => setOpen({ id })} onWindow={setOpen} />}
          <ScreenLink href={`${HREF.damage}?incident=${encodeURIComponent(incident.id)}`} className="flex min-h-11 items-center gap-1 border-t border-line px-4 py-2.5 text-[13px] font-medium text-sec underline-offset-2 hover:underline">
            {c.record_all}
          </ScreenLink>
        </>
      )}
      {open && <DamageRecord key={`${open.id}-${open.mode}`} id={open.id} start={open.mode} onClose={() => setOpen(null)} />}
    </Panel>
  );
}
