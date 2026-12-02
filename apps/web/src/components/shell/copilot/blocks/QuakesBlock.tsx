"use client";

import { NAV_ICONS } from "@/lib/icons";
import { useDict, type AiMessage, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { BlockTable, BT_HEAD, BT_NUM, BT_NUM_BARE, BT_TD, BT_TH, BT_TH_NUM, BT_TR, TONE_BAD, TONE_WARN } from "./BlockTable";

/** Séismes récents cités par la réponse. */
export function QuakesBlock({ rows }: { rows: NonNullable<AiMessage["quakes"]> }) {
  const t = useDict();
  const m = useModules();
  return (
    <BlockTable title={t.cp_tbl_seismic} icon={NAV_ICONS.seismic}>
      <thead>
        <tr className={BT_HEAD}>
          <th className={BT_TH}>{m.copilot.col_date}</th>
          <th className={BT_TH}>{m.copilot.col_region}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_mag}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_depth}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((q) => (
          <tr key={q.id} className={BT_TR}>
            <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] text-fg-3">
              {new Date(q.time).toLocaleString("fr-FR", { hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
            </td>
            <td className={BT_TD}>{q.region}</td>
            {/* Une magnitude sous 4 n'est pas une alerte : elle reste neutre. */}
            <td className={`${BT_NUM_BARE} font-semibold ${q.mag >= 5.5 ? TONE_BAD : q.mag >= 4 ? TONE_WARN : "text-fg"}`}>{q.mag.toFixed(1)}</td>
            <td className={BT_NUM}>{tpl(m.admin.cp_km, { n: q.depth })}</td>
          </tr>
        ))}
      </tbody>
    </BlockTable>
  );
}
