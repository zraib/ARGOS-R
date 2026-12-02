"use client";

import { UI_ICONS } from "@/lib/icons";
import { Pill } from "@/components/ui/Pill";
import { useDict, type AiMessage, useModules } from "@/lib/store";
import { BlockTable, BT_HEAD, BT_NUM, BT_TD, BT_TD_MUTED, BT_TH, BT_TH_NUM, BT_TR } from "./BlockTable";

/** Inventaire : stock, seuil et état (HS / sous seuil / OK). */
export function EquipmentBlock({ rows }: { rows: NonNullable<AiMessage["equipment"]> }) {
  const t = useDict();
  const m = useModules();
  return (
    <BlockTable title={t.cp_tbl_inventory} icon={UI_ICONS.archive}>
      <thead>
        <tr className={BT_HEAD}>
          <th className={BT_TH}>{m.copilot.col_equipment}</th>
          <th className={BT_TH}>{m.copilot.col_category}</th>
          <th className={BT_TH}>{m.copilot.col_unit}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_stock}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_threshold}</th>
          <th className={BT_TH}>{m.copilot.col_state}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((e, idx) => {
          const sousSeuil = e.seuil != null && e.stock <= e.seuil;
          const isHS = /hs|hors|servis|oos|répar/i.test(e.cond);
          const alert = isHS ? "red" : sousSeuil ? "amber" : "green";
          const label = isHS ? m.copilot.state_hs : sousSeuil ? m.copilot.state_below : m.copilot.state_ok;
          return (
            <tr key={`${e.id}-${idx}`} className={BT_TR}>
              <td className={BT_TD}>{e.desig}</td>
              <td className={BT_TD_MUTED}>{e.cat}</td>
              <td className={BT_TD_MUTED}>{e.unit || "—"}</td>
              <td className={BT_NUM}>{e.stock}</td>
              <td className={BT_NUM}>{e.seuil ?? "—"}</td>
              <td className="px-2.5 py-1.5">
                <Pill tone={alert as "green" | "amber" | "red"} label={label} size="sm" />
              </td>
            </tr>
          );
        })}
      </tbody>
    </BlockTable>
  );
}
