"use client";

import { NAV_ICONS } from "@/lib/icons";
import { type AiMessage, useModules } from "@/lib/store";
import { BlockTable, BT_HEAD, BT_TD, BT_TD_MUTED, BT_TH, BT_TR } from "./BlockTable";
import { sevBadge } from "../format";

/** Tableau des incidents cités par la réponse. */
export function IncidentsBlock({ rows }: { rows: NonNullable<AiMessage["incidents"]> }) {
  const m = useModules();
  return (
    <BlockTable title={m.copilot.col_incidents} icon={NAV_ICONS.incidents}>
      <thead>
        <tr className={BT_HEAD}>
          <th className={BT_TH}>{m.admin.cp_col_id}</th>
          <th className={BT_TH}>{m.copilot.col_title}</th>
          <th className={BT_TH}>{m.copilot.col_region}</th>
          <th className={BT_TH}>{m.copilot.col_sev}</th>
          <th className={BT_TH}>{m.copilot.col_status}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((i) => (
          <tr key={i.id} className={BT_TR}>
            <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] text-fg-3">{i.id}</td>
            <td className={BT_TD}>{i.titre}</td>
            <td className={BT_TD_MUTED}>{i.region || "—"}</td>
            <td className={`px-2.5 py-1.5 font-semibold ${sevBadge(i.sev)}`}>{i.sev || "—"}</td>
            <td className={BT_TD_MUTED}>{i.st || "—"}</td>
          </tr>
        ))}
      </tbody>
    </BlockTable>
  );
}
