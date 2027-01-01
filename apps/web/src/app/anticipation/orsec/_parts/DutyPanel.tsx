"use client";

import { useState } from "react";
import { useModules } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { UI_ICONS } from "@/lib/icons";
import type { OrsecBoardView } from "@/lib/orsec";
import { PostsModal } from "./PostsModal";

/** Qui est de permanence : à qui téléphoner quand la fonction n'est pas connectée. */
export function DutyPanel({ board, className }: { board: OrsecBoardView; className?: string }) {
  const a = useModules().anticipation.orsec;
  const [editing, setEditing] = useState(false);
  return (
    <>
      <DashPanel
        title={a.duty.title}
        className={className}
        empty={board.duty.length === 0 && a.duty.none}
        actions={
          board.canOrganise && (
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setEditing(true)}>
              <Icon path={UI_ICONS.edit} size={13} />
              {a.edit}
            </button>
          )
        }
      >
        <ul className="flex flex-col divide-y divide-line/60">
          {board.duty.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <Avatar nom={d.name} size={32} />
              <div className="min-w-0">
                <p dir="auto" className="break-words text-[13px] font-semibold leading-snug text-fg [text-align:match-parent]">{d.name}</p>
                <p dir="auto" className="break-words text-xs leading-snug text-fg-2 [text-align:match-parent]">{d.role}</p>
              </div>
            </li>
          ))}
        </ul>
      </DashPanel>
      {editing && <PostsModal list="duty" posts={board.duty} onClose={() => setEditing(false)} />}
    </>
  );
}
