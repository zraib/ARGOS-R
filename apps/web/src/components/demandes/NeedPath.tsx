"use client";

// ============================================================================
// IRIS — où en est une demande : son parcours, et le délai de réponse (ADR 0045)
//
// La même lecture pour celui qui demande et pour ceux qui répondent : les
// niveaux qu'elle a passés, celui où elle attend, la cellule qui la traite, et
// l'heure à laquelle IRIS alerte au-dessus si personne ne répond.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { alertedWho, levelsOf, type DispatchNeed } from "@/lib/data/dispatch";

export function NeedPath({ need }: { need: DispatchNeed }) {
  const d = useModules().demandes;
  const f = useFormat();
  const open = need.status === "open";
  const levels = levelsOf(need);
  const told = alertedWho(need);
  const passed = need.history.filter((e) => e.kind === "forwarded" && e.note).at(-1);
  return (
    <div className="flex flex-col gap-1.5">
      <ol aria-label={d.path} className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px]">
        {levels.map((level, i) => {
          const last = i === levels.length - 1;
          return (
            <li key={`${level}-${i}`} className="flex items-center gap-1.5" {...(last && open ? { "aria-current": "step" as const } : {})}>
              {i > 0 && <Icon path={UI_ICONS.chevronRight} size={11} strokeWidth={2.4} className="shrink-0 text-fg-3 rtl:rotate-180" />}
              <span className={`rounded-full border px-2 py-0.5 ${last && open ? "border-accent/50 bg-accent/10 font-semibold text-accent" : "border-line bg-surface-2 text-fg-2"}`}>{d.level[level]}</span>
            </li>
          );
        })}
      </ol>
      {open && (
        <p className="text-xs leading-snug text-fg-3">
          {tpl(d.waits, { at: d.at[need.level], time: f.when(need.since), cell: d.cell[need.cell] })}
          {need.alertAt && ` ${tpl(d.alert_at, { time: f.when(need.alertAt) })}`}
        </p>
      )}
      {open && told && need.alertedAt && (
        <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{tpl(d.alerted, { who: d.who[told], time: f.when(need.alertedAt) })}</p>
      )}
      {passed?.note && (
        <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(d.forwarded_note, { name: passed.byName || passed.by, note: passed.note })}</p>
      )}
    </div>
  );
}
