"use client";

import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useDict, useModules, type AiMessage } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { BlockTable, BT_NUM, BT_TD, BT_TD_MUTED, BT_TR, TONE_OK } from "./BlockTable";

/** Unités proposées (dix au plus), avec délai et couverture. */
export function UnitsBlock({ rows }: { rows: NonNullable<AiMessage["units"]> }) {
  const t = useDict();
  const a = useModules().admin;
  return (
    <BlockTable title={t.cp_tbl_units} icon={NAV_ICONS.units}>
      <tbody>
        {rows.slice(0, 10).map((u) => (
          <tr key={u.id} className={BT_TR}>
            <td className={BT_TD}>{u.nom}</td>
            <td className={BT_TD_MUTED}>{u.ville}</td>
            <td className={BT_NUM}>{tpl(a.cp_minutes, { n: u.etaMin })}</td>
            <td className="w-8 px-2.5 py-1.5 text-center">
              {/* Dans le délai : une coche, et le mot pour qui ne la voit pas. */}
              {u.within ? (
                <span role="img" aria-label={a.cp_within} title={a.cp_within} className={`inline-flex ${TONE_OK}`}>
                  <Icon path={UI_ICONS.check} size={13} strokeWidth={2.6} />
                </span>
              ) : (
                <span role="img" aria-label={a.cp_beyond} title={a.cp_beyond} className="text-fg-3">
                  —
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </BlockTable>
  );
}
