"use client";

import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useNow } from "@/components/incidents/useNow";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MUTED, TD_STRONG } from "@/components/ui/Table";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { isResponsibleRole } from "@/lib/responsibility";
import { useArgos, useModules } from "@/lib/store";
import type { MissingSitrep } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

const keyOf = (x: MissingSitrep) => `${x.entityKind}:${x.entityId}`;

/**
 * Les entités dont le compte rendu se fait attendre : qui en répond, depuis
 * quand, et le geste qui va avec. Relancé, le responsable reçoit une alerte ;
 * chacun lit ici qui l'a relancé, et quand (ADR 0075).
 */
export function LateReports({
  rows,
  total,
  kindLabel,
  children,
}: {
  rows: readonly MissingSitrep[];
  /** Avant filtre : une liste vide n'a pas le même sens. */
  total: number;
  kindLabel: (k: MissingSitrep["entityKind"]) => string;
  /** Sous « aucun résultat » : ce qui efface les filtres. */
  children?: ReactNode;
}) {
  const m = useModules();
  const c = m.conduite.reports;
  const { n, when, time, dateTime } = useFormat();
  const now = useNow(30_000);
  const cadence = useArgos((s) => s.sitrepCadenceMin);
  const remind = useArgos((s) => s.remindSitrep);
  const reminds = useCan("missions:create") && !isResponsibleRole(useArgos((s) => s.role));
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async (x: MissingSitrep) => {
    setBusy(keyOf(x));
    setProblem(null);
    const res = await remind(x);
    if (!res.ok) setProblem(res.message ?? c.remind_failed);
    setBusy(null);
  };

  /**
   * Un compte rendu attendu qui n'est jamais venu : ambre, comme tout ce qui
   * attend — sur un poste neuf c'est l'état de toutes les entités, et un mur
   * rouge n'y dirait plus rien. Un retard mesuré sur le précédent : rouge.
   */
  const overdue = (x: MissingSitrep) => {
    if (x.overdueMin < 0 || x.lastAt === null) return <Pill tone="amber" label={c.never} />;
    const label = x.overdueMin >= 60 ? tpl(c.overdue_h, { h: n(Math.floor(x.overdueMin / 60)), m: n(x.overdueMin % 60) }) : tpl(c.overdue_min, { n: n(x.overdueMin) });
    return <Pill tone="red" label={label} />;
  };
  const last = (x: MissingSitrep) => (x.lastAt === null ? "—" : dateTime(x.lastAt));
  const holders = (x: MissingSitrep) => x.holders.join(" · ") || "—";
  /** Relancé à l'instant : le bouton revient quand le responsable a eu le temps de répondre. */
  const waits = (x: MissingSitrep) => x.reminder !== undefined && now < Date.parse(x.reminder.againAt);
  const gesture = (x: MissingSitrep) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {x.reminder && (
        <span className="text-xs text-fg-2">
          {tpl(c.reminded, { name: x.reminder.byName, when: when(x.reminder.at) })}
          {reminds && waits(x) && <span className="block text-fg-3">{tpl(c.remind_again, { at: time(x.reminder.againAt) })}</span>}
        </span>
      )}
      {reminds && !waits(x) && (
        <button type="button" className="btn-secondaire cible-tactile shrink-0 px-3 py-1.5 text-xs" disabled={busy !== null} aria-label={tpl(c.remind_named, { name: x.nom })} onClick={() => void send(x)}>
          <Icon path={UI_ICONS.bell} size={13} />
          {c.remind}
        </button>
      )}
    </div>
  );

  return (
    <>
      <p className="text-xs text-fg-3">{tpl(c.cadence, { h: n(Math.max(1, Math.round(cadence / 60))) })}</p>
      {problem && <p role="alert" className="text-[13px] font-medium text-red-700 dark:text-danger-400">{problem}</p>}
      {total === 0 && <EmptyState carte label={c.late_none} />}
      {total > 0 && rows.length === 0 && <EmptyState carte label={m.conduite.no_match}>{children}</EmptyState>}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table caption={c.caption_late} headers={[m.reports.col_entity, c.kind_label, c.col_holder, c.col_last, c.col_overdue, ""]}>
            {rows.map((x) => (
              <tr key={keyOf(x)} className={TR}>
                <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{x.nom}</td>
                <td className={TD_MUTED}>{kindLabel(x.entityKind)}</td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{holders(x)}</td>
                <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{last(x)}</td>
                <td className={TD}>{overdue(x)}</td>
                <td className={TD}>{gesture(x)}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((x) => (
          <li key={keyOf(x)} className="carte flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div dir="auto" className="break-words text-sm font-semibold text-fg [text-align:match-parent]">{x.nom}</div>
                <div className="text-xs text-fg-2">{kindLabel(x.entityKind)}</div>
                <div dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{holders(x)}</div>
                {x.lastAt !== null && <div className="mt-0.5 text-xs tabular-nums text-fg-3">{last(x)}</div>}
              </div>
              <span className="shrink-0">{overdue(x)}</span>
            </div>
            {gesture(x)}
          </li>
        ))}
      </ul>
    </>
  );
}
