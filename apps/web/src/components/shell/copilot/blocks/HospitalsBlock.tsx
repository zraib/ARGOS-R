"use client";

import { NAV_ICONS } from "@/lib/icons";
import { useDict, type AiMessage, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { BlockTable, BT_HEAD, BT_NUM, BT_NUM_BARE, BT_TD, BT_TD_MUTED, BT_TH, BT_TH_NUM, BT_TR, TONE_BAD, TONE_OK, TONE_WARN } from "./BlockTable";
import { rowFreeIcu } from "@/lib/ai/assistant/rows";

/** Établissements de santé : lits, occupation, réanimation libre, distance. */
export function HospitalsBlock({ rows }: { rows: NonNullable<AiMessage["hospitals"]> }) {
  const t = useDict();
  const m = useModules();
  return (
    <BlockTable title={t.cp_tbl_health} icon={NAV_ICONS.hospitals}>
      <thead>
        <tr className={BT_HEAD}>
          <th className={BT_TH}>{m.copilot.col_facility}</th>
          <th className={BT_TH}>{m.copilot.col_city}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_beds}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_occ}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_icu_free}</th>
          <th className={BT_TH_NUM}>{m.copilot.col_dist}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((h) => {
          // Sans déclaration (`occPct` nul) : « — », jamais 0 % ni des lits libres supposés.
          const reaLibre = rowFreeIcu(h);
          const occ = h.occPct;
          return (
            <tr key={h.id} className={BT_TR}>
              <td className={BT_TD}>{h.nom}</td>
              <td className={BT_TD_MUTED}>{h.ville || "—"}</td>
              <td className={BT_NUM}>{h.lits}</td>
              <td className={occ === null ? BT_NUM : `${BT_NUM_BARE} ${occ >= 90 ? TONE_BAD : occ >= 70 ? TONE_WARN : TONE_OK}`}>
                {occ === null ? "—" : `${occ}%`}
              </td>
              <td className={BT_NUM}>{reaLibre ?? "—"}</td>
              <td className={BT_NUM}>{h.distanceKm != null ? tpl(m.admin.cp_km, { n: h.distanceKm.toFixed(1) }) : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </BlockTable>
  );
}
